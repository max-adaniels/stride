// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildFitFile } from "../../../tests/fixtures/build-fit";
import { parseFit } from "../import/fit";
import { deriveActivity } from "./derive";
import { constantStream, minimalParsedActivity } from "./test-helpers";

const profile = {
  maxHr: null,
  restingHr: null,
  zoneMethod: "watch" as const,
  birthYear: null,
  watchBounds: null,
};
const withHash = <T extends object>(a: T) => ({ ...a, fileSha256: "a".repeat(64) });

describe("deriveActivity", () => {
  const fit = withHash(parseFit(buildFitFile(), "1_ACTIVITY.fit"));
  const d = deriveActivity(fit, profile);

  it("computes five full splits plus a 240 m partial for the 5240 m fixture", () => {
    expect(d.splits).toHaveLength(6);
    expect(d.splits[5].distanceM).toBeCloseTo(240, 0);
  });
  it("finds a 1 km best effort and the longest distance", () => {
    expect(d.bestEfforts.find((b) => b.label === "1km")?.valueS).toBeGreaterThan(0);
    expect(d.bestEfforts.find((b) => b.label === "longest")?.valueM).toBeCloseTo(5240, 0);
  });
  it("ignores the file's watch zone bounds and uses the profile's zones", () => {
    expect(fit.watchZoneBounds).not.toBeNull();
    expect(d.hrZoneSeconds).toBeNull();
    const withMax = deriveActivity(fit, { ...profile, maxHr: 190 });
    expect(withMax.hrZoneSeconds).toHaveLength(5);
    const total = withMax.hrZoneSeconds!.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(fit.elapsedS);
  });
  it("simplifies the route to at most 200 points and records the start position", () => {
    expect(d.route!.coordinates.length).toBeLessThanOrEqual(200);
    expect(d.startLat).toBeCloseTo(10, 1);
    expect(d.startLng).toBeCloseTo(10, 1);
  });

  it("derives no route and no start position for an indoor activity", () => {
    const indoor = withHash(parseFit(buildFitFile({ gps: false }), "x.fit"));
    const r = deriveActivity(indoor, profile);
    expect(r.route).toBeNull();
    expect(r.startLat).toBeNull();
    expect(r.startLng).toBeNull();
  });

  it("falls back to the profile's maximum heart rate for zones when the file has no bounds", () => {
    const noBounds = withHash(parseFit(buildFitFile({ watchExtras: false }), "x.fit"));
    expect(deriveActivity(noBounds, profile).hrZoneSeconds).toBeNull();
    const r = deriveActivity(noBounds, { ...profile, maxHr: 190 });
    expect(r.hrZoneSeconds).toHaveLength(5);
  });

  it("uses heart-rate reserve zones when the owner chose that method and has max and resting set", () => {
    const reserve = deriveActivity(fit, {
      ...profile,
      maxHr: 190,
      restingHr: 60,
      zoneMethod: "reserve",
    });
    expect(reserve.hrZoneSeconds).toHaveLength(5);
    expect(reserve.hrZoneSeconds).not.toEqual(d.hrZoneSeconds);
  });

  it("does not throw for zero distance and returns empty splits and best efforts", () => {
    const flat = withHash(minimalParsedActivity({ distanceM: 0, stream: constantStream(0, 60) }));
    const r = deriveActivity(flat, profile);
    expect(r.splits).toEqual([]);
    expect(r.bestEfforts).toEqual([]);
  });

  it("returns null zone seconds when the stream has no heart rate", () => {
    const noHr = withHash(
      minimalParsedActivity({ watchZoneBounds: [100, 120, 140, 160, 180, 200] }),
    );
    expect(deriveActivity(noHr, profile).hrZoneSeconds).toBeNull();
  });
});
