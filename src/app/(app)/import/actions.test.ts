// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";

const getUser = vi.fn();
let fake = makeFakeDb();
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from: fake.from }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { applyWatchProfile } from "./actions";

const hints = { maxHr: 200, restingHr: 60, weightKg: 70.14, heightCm: 175, sex: "male" as const };
const noProfile = { maxHr: null, restingHr: null, heightCm: null, sex: null };
const tz: FakeResult = { data: { timezone: "Pacific/Auckland" } };

function setup(queues: Record<string, FakeResult[]>) {
  fake = makeFakeDb(queues);
}

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "user-1" } } });
  // 11:30 UTC on 9 Dec is already 10 Dec in Auckland.
  vi.useFakeTimers({ now: new Date("2026-12-09T11:30:00Z"), toFake: ["Date"] });
});
afterEach(() => vi.useRealTimers());

const profileUpserts = () =>
  (fake.calls.profiles ?? []).map((log) => argsOf(log, "upsert")).filter(Boolean);

describe("applyWatchProfile", () => {
  it("fails when not signed in", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    setup({});
    expect(await applyWatchProfile(hints)).toEqual({ ok: false, error: "Not signed in" });
    expect(fake.calls.profiles).toBeUndefined();
  });

  it("saves heart rates, height and sex as watch values", async () => {
    setup({ profiles: [{}, tz], body_measurements: [{}] });
    expect((await applyWatchProfile(hints)).ok).toBe(true);
    expect(profileUpserts()).toEqual([
      [
        {
          user_id: "user-1",
          max_hr: 200,
          resting_hr: 60,
          height_cm: 175,
          sex: "male",
          hr_source: "watch",
        },
        { onConflict: "user_id" },
      ],
    ]);
  });

  it("adds the weight as today's body entry in the profile time zone, to 1 decimal place", async () => {
    setup({ profiles: [{}, tz], body_measurements: [{}] });
    expect(await applyWatchProfile(hints)).toEqual({ ok: true, weight: "added" });
    expect(argsOf(fake.calls.body_measurements[0], "insert")).toEqual([
      { user_id: "user-1", measured_on: "2026-12-10", weight_kg: 70.1 },
    ]);
  });

  it("never overwrites an entry already logged today", async () => {
    setup({
      profiles: [{}, tz],
      body_measurements: [{ error: { code: "23505", message: "duplicate key" } }],
    });
    expect(await applyWatchProfile(hints)).toEqual({ ok: true, weight: "exists" });
    expect(argsOf(fake.calls.body_measurements[0], "upsert")).toBeUndefined();
    expect(argsOf(fake.calls.body_measurements[0], "update")).toBeUndefined();
  });

  it("skips a weight outside 30–300 kg and still saves the profile values", async () => {
    setup({ profiles: [{}] });
    expect(await applyWatchProfile({ ...hints, weightKg: 25 })).toEqual({
      ok: true,
      weight: "out_of_range",
    });
    expect(profileUpserts()).toHaveLength(1);
    expect(fake.calls.body_measurements).toBeUndefined();
  });

  it("with only a weight: adds the entry and writes no profile values", async () => {
    setup({ profiles: [tz], body_measurements: [{}] });
    expect(await applyWatchProfile({ ...noProfile, weightKg: 70 })).toEqual({
      ok: true,
      weight: "added",
    });
    expect(profileUpserts()).toEqual([]);
  });

  it("without a weight says none", async () => {
    setup({ profiles: [{}] });
    expect(await applyWatchProfile({ ...hints, weightKg: null })).toEqual({
      ok: true,
      weight: "none",
    });
    expect(fake.calls.body_measurements).toBeUndefined();
  });

  it("leaves out values the watch did not report", async () => {
    setup({ profiles: [{}] });
    await applyWatchProfile({ ...noProfile, restingHr: 60, weightKg: null });
    expect(profileUpserts()).toEqual([
      [{ user_id: "user-1", resting_hr: 60, hr_source: "watch" }, { onConflict: "user_id" }],
    ]);
  });

  it("rejects out-of-range values and a resting rate above the maximum", async () => {
    setup({});
    expect((await applyWatchProfile({ ...hints, maxHr: 500 })).ok).toBe(false);
    expect((await applyWatchProfile({ ...hints, restingHr: 210 })).ok).toBe(false);
    expect(fake.calls.profiles).toBeUndefined();
  });

  it("reports a database error", async () => {
    setup({ profiles: [{ error: { message: "x" } }] });
    expect((await applyWatchProfile(hints)).ok).toBe(false);
    setup({ profiles: [{}, tz], body_measurements: [{ error: { code: "XX000", message: "x" } }] });
    expect(await applyWatchProfile(hints)).toEqual({
      ok: false,
      error: "Could not save your weight",
    });
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("applyWatchProfile refuses a user over the import limit before writing anything", async () => {
    setup({});
    limitAction.mockResolvedValueOnce(TOO);
    expect(await applyWatchProfile(hints)).toEqual({ ok: false, error: TOO });
    expect(limitAction).toHaveBeenCalledWith("import", "user-1");
  });
});
