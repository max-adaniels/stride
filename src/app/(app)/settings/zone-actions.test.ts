// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, called, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";

const getUser = vi.fn();
let fake = makeFakeDb();
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from: fake.from }),
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));

import { addZone, deleteZone, type ZoneState } from "./zone-actions";

const IDLE: ZoneState = { status: "idle" };
const ZONE_ID = "11111111-1111-4111-8111-111111111111";

function form(over: Record<string, string> = {}) {
  const f = new FormData();
  const v = { label: "Home", lat: "-26.1", lng: "28.05", radius_m: "300", ...over };
  for (const [k, x] of Object.entries(v)) f.set(k, x);
  return f;
}

function db(count: number, insert: FakeResult = {}) {
  fake = makeFakeDb({ privacy_zones: [{ count }, insert] });
}

beforeEach(() => {
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  revalidatePath.mockReset();
  db(0);
});

describe("addZone", () => {
  it("adds a zone for this user", async () => {
    const r = await addZone(IDLE, form());
    expect(r.status).toBe("saved");
    const [countLog, insertLog] = fake.calls.privacy_zones;
    expect(called(countLog, "eq", "user_id", "u1")).toBe(true);
    expect(argsOf(insertLog, "insert")).toEqual([
      { user_id: "u1", label: "Home", lat: -26.1, lng: 28.05, radius_m: 300 },
    ]);
    expect(revalidatePath.mock.calls.map((c) => c[0]).sort()).toEqual([
      "/",
      "/activities",
      "/settings",
    ]);
  });

  it.each(["99", "1001", "300.5"])("rejects radius %s", async (radius_m) => {
    const r = await addZone(IDLE, form({ radius_m }));
    expect(r).toMatchObject({
      status: "error",
      fieldErrors: { radius_m: "Choose a radius from 100 to 1000 m" },
    });
    expect(fake.calls.privacy_zones).toBeUndefined();
  });

  it("rejects latitude 91 and longitude 181", async () => {
    const r = await addZone(IDLE, form({ lat: "91", lng: "181" }));
    expect(r.fieldErrors).toEqual({
      lat: "Enter a latitude from −90 to 90",
      lng: "Enter a longitude from −180 to 180",
    });
  });

  it("rejects an empty latitude", async () => {
    const r = await addZone(IDLE, form({ lat: "" }));
    expect(r.fieldErrors?.lat).toBe("Enter a latitude from −90 to 90");
  });

  it("defaults the label to Home and trims it", async () => {
    await addZone(IDLE, form({ label: "   " }));
    expect((argsOf(fake.calls.privacy_zones[1], "insert") as { label: string }[])[0].label).toBe(
      "Home",
    );
    db(0);
    await addZone(IDLE, form({ label: "  Work  " }));
    expect((argsOf(fake.calls.privacy_zones[1], "insert") as { label: string }[])[0].label).toBe(
      "Work",
    );
  });

  it("rejects a label over 40 characters", async () => {
    const r = await addZone(IDLE, form({ label: "x".repeat(41) }));
    expect(r.fieldErrors?.label).toBe("Use 40 characters or fewer");
  });

  it("refuses an eleventh zone", async () => {
    db(10);
    const r = await addZone(IDLE, form());
    expect(r).toEqual({ status: "error", formError: "You can have up to 10 privacy zones." });
    expect(fake.calls.privacy_zones).toHaveLength(1);
  });

  it("reports a failed save", async () => {
    db(0, { error: { message: "boom" } });
    const r = await addZone(IDLE, form());
    expect(r).toEqual({ status: "error", formError: "Could not save the zone. Try again." });
  });

  it("requires a signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const r = await addZone(IDLE, form());
    expect(r).toEqual({ status: "error", formError: "Not signed in" });
    expect(fake.calls.privacy_zones).toBeUndefined();
  });
});

describe("deleteZone", () => {
  it("deletes only this user's zone", async () => {
    fake = makeFakeDb({ privacy_zones: [{}] });
    expect(await deleteZone(ZONE_ID)).toEqual({});
    const [log] = fake.calls.privacy_zones;
    expect(called(log, "delete")).toBe(true);
    expect(called(log, "eq", "id", ZONE_ID)).toBe(true);
    expect(called(log, "eq", "user_id", "u1")).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
  });

  it("refuses a malformed id", async () => {
    expect(await deleteZone("nope")).toEqual({ error: "Could not delete the zone. Try again." });
    expect(fake.calls.privacy_zones).toBeUndefined();
  });

  it("reports a failed delete", async () => {
    fake = makeFakeDb({ privacy_zones: [{ error: { message: "boom" } }] });
    expect(await deleteZone(ZONE_ID)).toEqual({ error: "Could not delete the zone. Try again." });
  });

  it("requires a signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await deleteZone(ZONE_ID)).toEqual({ error: "Not signed in" });
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("addZone refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await addZone(IDLE, form())).toEqual({ status: "error", formError: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
  it("deleteZone refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await deleteZone(ZONE_ID)).toEqual({ error: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
});
