import { describe, expect, it } from "vitest";
import { called, makeFakeDb } from "@/lib/body/fake-db";
import { loadLatestRunStart, loadPrivacyZones } from "./privacy-load";

describe("loadPrivacyZones", () => {
  it("filters by user and maps radius_m", async () => {
    const fake = makeFakeDb({
      privacy_zones: [
        { data: [{ id: "z1", label: "Home", lat: -26.1, lng: 28.05, radius_m: 300 }] },
      ],
    });
    expect(await loadPrivacyZones(fake.db, "u1")).toEqual([
      { id: "z1", label: "Home", lat: -26.1, lng: 28.05, radiusM: 300 },
    ]);
    expect(called(fake.calls.privacy_zones[0], "eq", "user_id", "u1")).toBe(true);
  });

  it("throws on a read error", async () => {
    const fake = makeFakeDb({ privacy_zones: [{ error: { message: "boom" } }] });
    await expect(loadPrivacyZones(fake.db, "u1")).rejects.toThrow("boom");
  });
});

describe("loadLatestRunStart", () => {
  it("returns the newest run start with a position, for this user", async () => {
    const fake = makeFakeDb({ activities: [{ data: { start_lat: -26.1, start_lng: 28.05 } }] });
    expect(await loadLatestRunStart(fake.db, "u1")).toEqual([-26.1, 28.05]);
    const [log] = fake.calls.activities;
    expect(called(log, "eq", "user_id", "u1")).toBe(true);
    expect(called(log, "order", "started_at", { ascending: false })).toBe(true);
  });

  it("returns null when there is none or the read fails", async () => {
    expect(
      await loadLatestRunStart(makeFakeDb({ activities: [{ data: null }] }).db, "u1"),
    ).toBeNull();
    expect(
      await loadLatestRunStart(makeFakeDb({ activities: [{ error: { message: "x" } }] }).db, "u1"),
    ).toBeNull();
  });
});
