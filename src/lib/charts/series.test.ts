import { describe, expect, it } from "vitest";
import type { Stream } from "@/lib/activity/types";
import { buildChartPoints, walkingRanges } from "./series";

function stream(
  n: number,
  f: (i: number) => Partial<Record<"spd" | "hr" | "lat", number | null>> = () => ({}),
): Stream {
  const idx = Array.from({ length: n }, (_, i) => i);
  return {
    t: idx.map((i) => i * 5),
    lat: idx.map((i) => f(i).lat ?? -26 + i * 1e-5),
    lng: idx.map((i) => 28 + i * 1e-5),
    dist: idx.map((i) => i * 14),
    alt: idx.map(() => 1500),
    hr: idx.map((i) => f(i).hr ?? 150),
    cad: idx.map(() => 80),
    spd: idx.map((i) => (f(i).spd === undefined ? 2.8 : f(i).spd!)),
  };
}

describe("buildChartPoints", () => {
  it("carries no coordinates, so no location reaches the browser with the charts", () => {
    const keys = Object.keys(buildChartPoints(stream(20))[0]);
    expect(keys).not.toContain("lat");
    expect(keys).not.toContain("lng");
  });

  it("keeps nulls for stationary samples in short streams", () => {
    const s = stream(20, (i) => (i === 10 ? { spd: 0.1 } : {}));
    const pts = buildChartPoints(s);
    expect(pts).toHaveLength(20);
    expect(pts[10].pace).toBeNull();
    expect(pts[9].pace).toBeCloseTo(1000 / 2.8, 3);
  });

  it("downsamples a 3-hour stream to at most 600 points with finite paces", () => {
    const s = stream(21600, (i) => (i % 50 === 0 ? { spd: null } : { spd: 2 + Math.sin(i / 100) }));
    const pts = buildChartPoints(s);
    expect(pts.length).toBeLessThanOrEqual(600);
    expect(pts.length).toBeGreaterThan(300);
    for (const p of pts) {
      expect(p.pace === null || Number.isFinite(p.pace)).toBe(true);
    }
  });

  it("returns an empty list when no sample carries a distance", () => {
    const s = stream(5);
    s.dist = s.dist.map(() => null);
    expect(buildChartPoints(s)).toEqual([]);
  });
});

describe("walkingRanges", () => {
  it("converts walk segments from time to distance", () => {
    const pts = buildChartPoints(stream(100));
    const ranges = walkingRanges(
      [
        { kind: "run", startOffsetS: 0, durationS: 100 },
        { kind: "walk", startOffsetS: 100, durationS: 50 },
        { kind: "walk", startOffsetS: 300, durationS: 25 },
      ],
      pts,
    );
    expect(ranges).toHaveLength(2);
    expect(ranges[0].x1).toBeCloseTo(280, 0);
    expect(ranges[0].x2).toBeCloseTo(420, 0);
  });
});

describe("yDomain", () => {
  it("clips extreme outliers so walking does not stretch the pace axis", async () => {
    const { yDomain } = await import("./series");
    const base = Array.from({ length: 100 }, (_, i) => ({
      distM: i * 10,
      t: i,
      pace: 330 + (i % 5),
      hr: 150,
      alt: null,
      cad: null,
      lat: null,
      lng: null,
    }));
    base[50] = { ...base[50], pace: 1200 };
    const [lo, hi] = yDomain(base, "pace")!;
    expect(lo).toBeGreaterThan(300);
    expect(hi).toBeLessThan(500);
  });

  it("returns null when there is no data", async () => {
    const { yDomain } = await import("./series");
    expect(yDomain([], "pace")).toBeNull();
  });
});
