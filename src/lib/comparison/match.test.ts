import { describe, expect, it } from "vitest";
import { distanceBetweenM, isSameRoute, isSimilar, paceOf } from "./match";
import { makeRun } from "./test-helpers";

const target = makeRun({ id: "target", startedAt: "2026-12-01T07:00:00Z" });

describe("isSimilar", () => {
  it("accepts a distance exactly 15 percent longer", () => {
    expect(isSimilar(target, makeRun({ distanceM: 5750 }))).toBe(true);
  });

  it("rejects a distance just over 15 percent longer", () => {
    expect(isSimilar(target, makeRun({ distanceM: 5751 }))).toBe(false);
  });

  it("accepts a distance exactly 15 percent shorter", () => {
    expect(isSimilar(target, makeRun({ distanceM: 4250 }))).toBe(true);
  });

  it("rejects another sport at the same distance", () => {
    expect(isSimilar(target, makeRun({ sport: "walking" }))).toBe(false);
  });

  it("rejects a run started at the same moment or later", () => {
    expect(isSimilar(target, makeRun({ startedAt: target.startedAt }))).toBe(false);
    expect(isSimilar(target, makeRun({ startedAt: "2026-12-02T07:00:00Z" }))).toBe(false);
  });

  it("rejects the run itself", () => {
    expect(isSimilar(target, { ...target, startedAt: "2026-11-01T07:00:00Z" })).toBe(false);
  });
});

describe("isSameRoute", () => {
  // 0.0018 degrees of latitude is about 200 m.
  const metresNorth = (m: number) => target.startLat! + m / 111_195;

  it("accepts a start 199 m away and a distance 10 percent longer", () => {
    expect(isSameRoute(target, makeRun({ startLat: metresNorth(199), distanceM: 5500 }))).toBe(
      true,
    );
  });

  it("rejects a start 201 m away", () => {
    expect(isSameRoute(target, makeRun({ startLat: metresNorth(201) }))).toBe(false);
  });

  it("rejects a distance more than 10 percent longer", () => {
    expect(isSameRoute(target, makeRun({ distanceM: 5501 }))).toBe(false);
  });

  it("never matches a run without a start point", () => {
    expect(isSameRoute(target, makeRun({ startLat: null, startLng: null }))).toBe(false);
    expect(isSameRoute({ ...target, startLat: null }, makeRun())).toBe(false);
  });
});

describe("distanceBetweenM", () => {
  it("is about 111 km per degree of latitude", () => {
    expect(distanceBetweenM(0, 0, 1, 0)).toBeCloseTo(111_195, -2);
  });
});

describe("paceOf", () => {
  it("is moving seconds per km", () => {
    expect(paceOf(makeRun())).toBe(360);
  });

  it("is null when distance or time is zero", () => {
    expect(paceOf(makeRun({ distanceM: 0 }))).toBeNull();
    expect(paceOf(makeRun({ movingS: 0 }))).toBeNull();
  });
});
