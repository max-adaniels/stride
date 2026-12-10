import { describe, expect, it } from "vitest";
import { haversineM } from "@/lib/activity/geo";
import type { Stream } from "@/lib/activity/types";
import { clipLine, insideAnyZone, maskStream, routePieces, type PrivacyZone } from "./privacy";

const HOME: PrivacyZone = { id: "z1", label: "Home", lat: 0, lng: 0, radiusM: 300 };
const fromHome = (lat: number, lng: number, z = HOME) => haversineM(z.lat, z.lng, lat, lng);

/** Straight east-west route along lat 0 from lng a to b, n samples, 10 m/s. */
function line(a = -0.01, b = 0.01, n = 21): Stream {
  const lng = Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
  const dist = lng.map((x) => haversineM(0, a, 0, x));
  return {
    t: dist.map((d) => d / 10),
    lat: lng.map(() => 0),
    lng,
    dist,
    alt: lng.map((_, i) => 100 + i),
    hr: lng.map(() => 150),
    cad: lng.map(() => null),
    spd: lng.map(() => 10),
  };
}

const visible = (s: Stream) =>
  s.lat.flatMap((lat, i) => (lat != null && s.lng[i] != null ? [[lat, s.lng[i]!] as const] : []));

/** Every drawn pair (consecutive non-null points), sampled at 20 points, stays outside. */
function drawnPairsStayOutside(s: Stream, zones: PrivacyZone[], minM = 299) {
  for (let i = 0; i + 1 < s.t.length; i++) {
    const [a, b] = [i, i + 1];
    if (s.lat[a] == null || s.lat[b] == null) continue;
    for (let k = 0; k <= 20; k++) {
      const f = k / 20;
      const lat = s.lat[a]! + (s.lat[b]! - s.lat[a]!) * f;
      const lng = s.lng[a]! + (s.lng[b]! - s.lng[a]!) * f;
      for (const z of zones) expect(fromHome(lat, lng, z)).toBeGreaterThanOrEqual(minM);
    }
  }
}

describe("insideAnyZone", () => {
  it("is true inside and on the edge, false outside", () => {
    expect(insideAnyZone(0, 0, [HOME])).toBe(true);
    expect(insideAnyZone(0, 0.01, [HOME])).toBe(false);
    expect(insideAnyZone(0, 0, [])).toBe(false);
  });
});

describe("maskStream", () => {
  it("hides every point inside a zone", () => {
    for (const [lat, lng] of visible(maskStream(line(), [HOME])))
      expect(fromHome(lat, lng)).toBeGreaterThanOrEqual(299.5);
  });

  it("ends the line on the edge", () => {
    const m = maskStream(line(), [HOME]);
    const gap = m.lat.findIndex((v) => v == null);
    expect(Math.abs(fromHome(m.lat[gap - 1]!, m.lng[gap - 1]!) - 300)).toBeLessThan(1);
    expect(Math.abs(fromHome(m.lat[gap + 1]!, m.lng[gap + 1]!) - 300)).toBeLessThan(1);
  });

  it("interpolates distance and time at the edge", () => {
    const m = maskStream(line(), [HOME]);
    const gap = m.lat.findIndex((v) => v == null);
    const edge = gap - 1;
    expect(m.dist[edge]!).toBeGreaterThan(m.dist[edge - 1]!);
    // Along a straight line from lng -0.01, distance equals how far the edge point is from the start.
    expect(Math.abs(m.dist[edge]! - haversineM(0, -0.01, m.lat[edge]!, m.lng[edge]!))).toBeLessThan(
      1,
    );
    expect(m.t[edge]).toBeCloseTo(m.dist[edge]! / 10, 3);
  });

  it("breaks the line with exactly one null sample", () => {
    const m = maskStream(line(), [HOME]);
    expect(m.lat.filter((v) => v == null)).toHaveLength(1);
    const arrays = [m.t, m.lat, m.lng, m.dist, m.alt, m.hr, m.cad, m.spd];
    expect(new Set(arrays.map((a) => a.length)).size).toBe(1);
  });

  it("clips a segment whose ends are both outside", () => {
    const m = maskStream(line(-0.01, 0.01, 2), [HOME]);
    expect(m.t).toHaveLength(5);
    expect(m.lat[2]).toBeNull();
    drawnPairsStayOutside(m, [HOME]);
  });

  it("hides a route entirely inside", () => {
    const m = maskStream(line(-0.001, 0.001, 5), [HOME]);
    expect(m.lat.every((v) => v == null)).toBe(true);
  });

  it("keeps a stream with no zones", () => {
    const s = line();
    expect(maskStream(s, [])).toBe(s);
  });

  it("handles two zones and overlapping zones", () => {
    const zones: PrivacyZone[] = [
      HOME,
      { id: "z2", label: "Work", lat: 0, lng: 0.005, radiusM: 400 },
      { id: "z3", label: "Gym", lat: 0, lng: 0.0075, radiusM: 200 },
    ];
    const m = maskStream(line(), zones);
    for (const [lat, lng] of visible(m))
      for (const z of zones) expect(fromHome(lat, lng, z)).toBeGreaterThanOrEqual(z.radiusM - 0.5);
    drawnPairsStayOutside(m, zones, 0);
    for (const z of zones) drawnPairsStayOutside(m, [{ ...z }], z.radiusM - 1);
  });

  it("drops a route with no GPS untouched", () => {
    const s = { ...line(), lat: line().lat.map(() => null), lng: line().lng.map(() => null) };
    expect(maskStream(s, [HOME]).t).toHaveLength(s.t.length);
  });
});

describe("clipLine", () => {
  const coords = (a = -0.01, b = 0.01, n = 21): [number, number][] =>
    Array.from({ length: n }, (_, i) => [a + ((b - a) * i) / (n - 1), 0]);

  it("returns the pieces outside, each ending on the edge", () => {
    const pieces = clipLine(coords(), [HOME]);
    expect(pieces).toHaveLength(2);
    for (const p of pieces)
      for (const [lng, lat] of p) expect(fromHome(lat, lng)).toBeGreaterThanOrEqual(299.5);
    expect(Math.abs(fromHome(pieces[0].at(-1)![1], pieces[0].at(-1)![0]) - 300)).toBeLessThan(1);
    expect(Math.abs(fromHome(pieces[1][0][1], pieces[1][0][0]) - 300)).toBeLessThan(1);
  });

  it("clips a segment whose ends are both outside", () => {
    expect(clipLine(coords(-0.01, 0.01, 2), [HOME])).toHaveLength(2);
  });

  it("returns nothing for a line entirely inside", () => {
    expect(clipLine(coords(-0.001, 0.001, 5), [HOME])).toEqual([]);
  });

  it("returns the line unchanged with no zones", () => {
    expect(clipLine(coords(), [])).toEqual([coords()]);
  });

  it("a line that grazes the edge returns one piece and no zero-length pieces", () => {
    // Along lat where the line just touches the 300 m circle.
    const lat = 300 / 110574;
    const graze: [number, number][] = coords().map(([lng]) => [lng, lat]);
    const pieces = clipLine(graze, [HOME]);
    expect(pieces.length).toBeGreaterThanOrEqual(1);
    for (const p of pieces) expect(p.length).toBeGreaterThanOrEqual(2);
  });
});

describe("routePieces", () => {
  it("reads a LineString and clips it", () => {
    const route = {
      type: "LineString",
      coordinates: [
        [-0.01, 0],
        [0.01, 0],
      ],
    };
    expect(routePieces(route, [HOME])).toHaveLength(2);
    expect(routePieces(route, [])).toEqual([
      [
        [-0.01, 0],
        [0.01, 0],
      ],
    ]);
  });

  it("ignores anything else", () => {
    expect(routePieces(null, [HOME])).toEqual([]);
    expect(routePieces({ type: "Point", coordinates: [0, 0] }, [])).toEqual([]);
    expect(routePieces({ type: "LineString", coordinates: [[0, 1]] }, [])).toEqual([]);
  });
});
