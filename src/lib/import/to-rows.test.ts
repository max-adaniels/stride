// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildFitFile } from "../../../tests/fixtures/build-fit";
import { deriveActivity } from "../activity/derive";
import { buildImportPayload } from "./to-rows";
import { parseFit } from "./fit";

const profile = {
  maxHr: 190,
  restingHr: null,
  zoneMethod: "watch" as const,
  birthYear: null,
  watchBounds: null,
};

describe("buildImportPayload", () => {
  const a = { ...parseFit(buildFitFile(), "12345678901_ACTIVITY.fit"), fileSha256: "b".repeat(64) };
  const p = buildImportPayload(a, deriveActivity(a, profile), "Africa/Johannesburg");

  it("uses snake_case column names and whole numbers for integer columns", () => {
    expect(p.activity).toMatchObject({
      source: "fit",
      sport: "running",
      timezone: "Africa/Johannesburg",
      started_at: "2026-11-07T04:30:00.000Z",
      moving_s: 2700,
      distance_m: 5240,
      avg_hr: 158,
      garmin_activity_id: 12345678901,
      utc_offset_min: 120,
      is_run_walk: true,
      has_gps: true,
      file_sha256: "b".repeat(64),
    });
    for (const k of ["elapsed_s", "moving_s", "calories", "utc_offset_min"] as const) {
      expect(Number.isInteger(p.activity[k])).toBe(true);
    }
    expect(p.activity.hr_zone_seconds).toHaveLength(5);
    expect(p.activity.hr_zone_seconds!.every(Number.isInteger)).toBe(true);
  });
  it("maps laps, segments, splits and best efforts", () => {
    expect(p.laps).toHaveLength(6);
    expect(p.laps[0]).toHaveProperty("start_offset_s");
    expect(p.segments).toHaveLength(22);
    expect(p.segments[0]).toMatchObject({ kind: "run" });
    expect(p.splits[0]).toMatchObject({ split_index: 1 });
    expect(p.best.map((b) => b.label)).toContain("longest");
  });
  it("passes the stream through untouched", () => {
    expect(p.stream).toBe(a.stream);
  });
  it("never lets elapsed or moving time round down to zero", () => {
    const tiny = { ...a, elapsedS: 0.2, movingS: 0.2 };
    const q = buildImportPayload(tiny, deriveActivity(tiny, profile), "UTC");
    expect(q.activity.elapsed_s).toBe(1);
    expect(q.activity.moving_s).toBe(1);
  });
});
