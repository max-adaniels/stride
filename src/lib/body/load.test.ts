// @vitest-environment node
import { describe, expect, it } from "vitest";
import { called, makeFakeDb } from "./fake-db";
import { loadBodyDetails, loadBodyEntries } from "./load";

const row = (over: Record<string, unknown> = {}) => ({
  id: "b1",
  measured_on: "2026-12-08",
  weight_kg: "72.4",
  body_fat_pct: null,
  resting_hr: 52,
  note: null,
  ...over,
});

describe("loadBodyEntries", () => {
  it("reads this user's entries newest first, as numbers", async () => {
    const { db, calls } = makeFakeDb({ body_measurements: [{ data: [row()] }] });
    expect(await loadBodyEntries(db, "u1")).toEqual([
      {
        id: "b1",
        measuredOn: "2026-12-08",
        weightKg: 72.4,
        bodyFatPct: null,
        restingHr: 52,
        note: null,
      },
    ]);
    const log = calls.body_measurements[0];
    expect(called(log, "eq", "user_id", "u1")).toBe(true);
    expect(called(log, "order", "measured_on", { ascending: false })).toBe(true);
    expect(called(log, "order", "id", { ascending: true })).toBe(true);
  });

  it("pages past 1,000 rows", async () => {
    const page = Array.from({ length: 1000 }, (_, i) => row({ id: `b${i}` }));
    const { db, calls } = makeFakeDb({
      body_measurements: [{ data: page }, { data: [row({ id: "last" })] }],
    });
    expect(await loadBodyEntries(db, "u1")).toHaveLength(1001);
    expect(called(calls.body_measurements[1], "range", 1000, 1999)).toBe(true);
  });

  it("throws on a database error", async () => {
    const { db } = makeFakeDb({ body_measurements: [{ error: { message: "boom" } }] });
    await expect(loadBodyEntries(db, "u1")).rejects.toThrow("boom");
  });
});

describe("loadBodyDetails", () => {
  it("reads height, sex and resting heart rate from this user's profile", async () => {
    const { db, calls } = makeFakeDb({
      profiles: [{ data: { height_cm: "178.0", sex: "male", resting_hr: 55 } }],
    });
    expect(await loadBodyDetails(db, "u1")).toEqual({ heightCm: 178, sex: "male", restingHr: 55 });
    expect(called(calls.profiles[0], "eq", "user_id", "u1")).toBe(true);
  });

  it("gives blanks without a profile row", async () => {
    const { db } = makeFakeDb({ profiles: [{ data: null }] });
    expect(await loadBodyDetails(db, "u1")).toEqual({ heightCm: null, sex: null, restingHr: null });
  });
});
