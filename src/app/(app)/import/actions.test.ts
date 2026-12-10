// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const upsert = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from: () => ({ upsert }) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { applyWatchProfile } from "./actions";

const hints = { maxHr: 200, restingHr: 60, weightKg: 70.1, heightCm: 175, sex: "male" as const };

beforeEach(() => {
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  upsert.mockReset().mockResolvedValue({ error: null });
});

describe("applyWatchProfile", () => {
  it("fails when not signed in", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await applyWatchProfile(hints)).toEqual({ ok: false, error: "Not signed in" });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("saves heart rates, height and sex as watch values, and never the weight", async () => {
    expect(await applyWatchProfile(hints)).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: "user-1",
        max_hr: 200,
        resting_hr: 60,
        height_cm: 175,
        sex: "male",
        hr_source: "watch",
      },
      { onConflict: "user_id" },
    );
  });

  it("leaves out values the watch did not report", async () => {
    await applyWatchProfile({
      maxHr: null,
      restingHr: 60,
      weightKg: null,
      heightCm: null,
      sex: null,
    });
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "user-1", resting_hr: 60, hr_source: "watch" },
      { onConflict: "user_id" },
    );
  });

  it("rejects out-of-range values and a resting rate above the maximum", async () => {
    expect((await applyWatchProfile({ ...hints, maxHr: 500 })).ok).toBe(false);
    expect((await applyWatchProfile({ ...hints, restingHr: 210 })).ok).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("reports a database error", async () => {
    upsert.mockResolvedValue({ error: { message: "x" } });
    expect((await applyWatchProfile(hints)).ok).toBe(false);
  });
});
