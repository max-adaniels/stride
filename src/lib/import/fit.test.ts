// @vitest-environment node
import { describe, expect, it } from "vitest";
import { Encoder, Profile } from "@garmin/fitsdk";
import { buildFitFile } from "../../../tests/fixtures/build-fit";
import { parseFit } from "./fit";

const NAME = "12345678901_ACTIVITY.fit";

describe("parseFit on a synthetic Forerunner 55 run/walk file", () => {
  const a = parseFit(buildFitFile(), NAME);

  it("reads the session totals", () => {
    expect(a.source).toBe("fit");
    expect(a.sport).toBe("running");
    expect(a.distanceM).toBe(5240);
    expect(a.movingS).toBe(2700);
    expect(a.elapsedS).toBeGreaterThan(2700);
    expect(a.avgHr).toBe(158);
    expect(a.maxHr).toBe(176);
    expect(a.hasGps).toBe(true);
    expect(a.garminDevice).toBe("fr55");
  });

  it("keeps all 546 records with times in seconds from the start", () => {
    expect(a.stream!.t).toHaveLength(546);
    expect(a.stream!.t[0]).toBe(0);
    const steps = a.stream!.t.slice(1).map((t, i) => t - a.stream!.t[i]);
    expect(Math.min(...steps)).toBe(1);
    expect(Math.max(...steps)).toBe(14);
  });

  it("converts semicircles to degrees and cadence to steps per minute", () => {
    expect(a.stream!.lat[0]).toBeGreaterThan(9.9);
    expect(a.stream!.lat[0]).toBeLessThan(10.1);
    expect(a.stream!.cad[0]).toBeCloseTo(135.375, 3);
    expect(a.avgCadenceSpm).toBeGreaterThanOrEqual(134);
    expect(a.avgCadenceSpm).toBeLessThanOrEqual(136);
  });

  it("reads laps, run/walk segments and the Garmin id", () => {
    expect(a.laps).toHaveLength(6);
    expect(a.segments.filter((s) => s.kind === "run")).toHaveLength(10);
    expect(a.segments.filter((s) => s.kind === "walk")).toHaveLength(12);
    expect(a.isRunWalk).toBe(true);
    expect(a.garminActivityId).toBe(12345678901);
  });

  it("reads local time offset, watch zone bounds and profile hints without applying them", () => {
    expect(a.startedAt).toBe("2026-11-07T04:30:00.000Z");
    expect(a.utcOffsetMin).toBe(120);
    expect(a.watchZoneBounds).toEqual([100, 120, 140, 160, 180, 200]);
    expect(a.profileHints).toEqual({
      maxHr: 200,
      restingHr: 60,
      weightKg: 70.1,
      heightCm: 175,
      sex: "male",
    });
  });
});

describe("parseFit edge cases", () => {
  it("imports an indoor file with no coordinates as has_gps false", () => {
    const a = parseFit(buildFitFile({ gps: false }), "x.fit");
    expect(a.hasGps).toBe(false);
    expect(a.stream!.lat.every((v) => v === null)).toBe(true);
  });

  it("falls back to speed and altitude when the enhanced fields are absent", () => {
    const a = parseFit(buildFitFile({ enhanced: false }), "x.fit");
    expect(a.stream!.spd[0]).toBeGreaterThan(1);
    expect(a.stream!.alt[0]).toBeGreaterThan(1000);
  });

  it("is not a run/walk file without watch splits, and has no zone bounds or hints", () => {
    const a = parseFit(buildFitFile({ watchExtras: false }), "x.fit");
    expect(a.isRunWalk).toBe(false);
    expect(a.segments).toEqual([]);
    expect(a.watchZoneBounds).toBeNull();
    expect(a.profileHints).toBeNull();
  });

  it("rejects a file with no session as 'Not an activity file'", () => {
    expect(() => parseFit(buildFitFile({ session: false }), "x.fit")).toThrow(
      "Not an activity file",
    );
  });

  it("rejects a file with a session but no records as 'Not an activity file'", () => {
    expect(() => parseFit(buildFitFile({ recordMessages: false }), "x.fit")).toThrow(
      "Not an activity file",
    );
  });

  it("rejects a settings-style file that has only file_id and device_info", () => {
    const e = new Encoder();
    e.onMesg(Profile.MesgNum.FILE_ID, {
      type: "settings",
      manufacturer: "garmin",
      product: 3869,
    } as Parameters<Encoder["onMesg"]>[1]);
    expect(() => parseFit(e.close(), "x.fit")).toThrow("Not an activity file");
  });

  it("rejects truncated and non-FIT bytes as 'Not a valid FIT file'", () => {
    const bytes = buildFitFile();
    expect(() => parseFit(bytes.slice(0, 200), "x.fit")).toThrow("Not a valid FIT file");
    expect(() => parseFit(new TextEncoder().encode("hello world, not fit"), "x.fit")).toThrow(
      "Not a valid FIT file",
    );
  });

  it("reads a 6 hour recording thinned to at most 21,600 samples", () => {
    const a = parseFit(buildFitFile({ records: 30000 }), "x.fit");
    expect(a.stream!.t.length).toBeLessThanOrEqual(21600);
  });
});
