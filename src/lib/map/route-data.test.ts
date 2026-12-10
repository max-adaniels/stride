import { describe, expect, it } from "vitest";
import type { Stream } from "@/lib/activity/types";
import { buildRouteMapData } from "./route-data";

function stream(n: number, over: Partial<Stream> = {}): Stream {
  const idx = Array.from({ length: n }, (_, i) => i);
  return {
    t: idx.map((i) => i * 5),
    lat: idx.map((i) => -26 + i * 0.0001),
    lng: idx.map((i) => 28 + i * 0.0002),
    dist: idx.map((i) => i * 20),
    alt: idx.map(() => null),
    hr: idx.map((i) => 120 + (i % 40)),
    cad: idx.map(() => null),
    spd: idx.map((i) => 2 + (i % 7) * 0.2),
    ...over,
  };
}

describe("buildRouteMapData", () => {
  it("returns null when no sample has a position", () => {
    const s = stream(10, { lat: Array(10).fill(null), lng: Array(10).fill(null) });
    expect(buildRouteMapData(s, null)).toBeNull();
  });

  it("returns null for a single fix", () => {
    expect(buildRouteMapData(stream(1), null)).toBeNull();
  });

  it("carries all four colourings and the kilometre on each feature", () => {
    const data = buildRouteMapData(stream(50), null)!;
    const f = data.collection.features[0];
    expect(Object.keys(f.properties).sort()).toEqual(["hr", "km", "pace", "plain", "time"]);
    expect(f.properties.plain).toBe("#0B6E69");
    expect(f.properties.time).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("numbers kilometres from 1 and uses 0 when the distance is missing", () => {
    const dist: (number | null)[] = Array.from({ length: 30 }, (_, i) => i * 100);
    dist[3] = null;
    const data = buildRouteMapData(stream(30, { dist }), null)!;
    const km = data.collection.features.map((f) => f.properties.km);
    expect(km[0]).toBe(1);
    expect(km[2]).toBe(0);
    expect(km[km.length - 1]).toBe(3);
    expect(km).toContain(2);
  });

  it("keeps a segment that ends exactly on a kilometre mark in that kilometre", () => {
    const dist: (number | null)[] = [0, 500, 1000, 1500, 2000];
    const km = buildRouteMapData(stream(5, { dist }), null)!.collection.features.map(
      (f) => f.properties.km,
    );
    expect(km).toEqual([1, 1, 2, 2]);
  });

  it("gives each kilometre a bounding box and none for km 0", () => {
    const dist: (number | null)[] = Array.from({ length: 30 }, (_, i) => i * 100);
    dist[3] = null;
    const data = buildRouteMapData(stream(30, { dist }), null)!;
    expect(Object.keys(data.kmBounds)).not.toContain("0");
    const [[minLng, minLat], [maxLng, maxLat]] = data.kmBounds[1];
    for (const f of data.collection.features.filter((x) => x.properties.km === 1)) {
      for (const [lng, lat] of f.geometry.coordinates) {
        expect(lng).toBeGreaterThanOrEqual(minLng);
        expect(lng).toBeLessThanOrEqual(maxLng);
        expect(lat).toBeGreaterThanOrEqual(minLat);
        expect(lat).toBeLessThanOrEqual(maxLat);
      }
    }
  });

  it("builds one line piece for a clean single-km stream and breaks at a gap", () => {
    const clean = buildRouteMapData(stream(10), null)!.lines;
    expect(clean).toHaveLength(1);
    expect(clean[0].km).toBe(1);
    const s = stream(10);
    s.lat[5] = null;
    const lines = buildRouteMapData(s, null)!.lines;
    expect(lines).toHaveLength(2);
    for (const piece of lines) expect(piece.coordinates.length).toBeGreaterThanOrEqual(2);
    // The gap is a real break: the pieces do not share an end point.
    expect(lines[0].coordinates.at(-1)).not.toEqual(lines[1].coordinates[0]);
  });

  it("splits line pieces at a kilometre boundary and repeats the boundary point", () => {
    const dist = Array.from({ length: 30 }, (_, i) => i * 100);
    const lines = buildRouteMapData(stream(30, { dist }), null)!.lines;
    expect(lines.map((l) => l.km)).toEqual([1, 2, 3]);
    for (let i = 1; i < lines.length; i++) {
      expect(lines[i].coordinates[0]).toEqual(lines[i - 1].coordinates.at(-1));
    }
    for (const piece of lines) expect(piece.coordinates.length).toBeGreaterThanOrEqual(2);
  });

  it("allows a km 0 piece where the distance is missing", () => {
    const dist: (number | null)[] = Array.from({ length: 30 }, (_, i) => i * 100);
    dist[3] = null;
    const lines = buildRouteMapData(stream(30, { dist }), null)!.lines;
    expect(lines.some((l) => l.km === 0)).toBe(true);
    for (const piece of lines) expect(piece.coordinates.length).toBeGreaterThanOrEqual(2);
  });

  it("caps a three-hour run so the payload stays small", () => {
    const data = buildRouteMapData(stream(21600), null, 1500)!;
    expect(data.collection.features.length).toBeLessThanOrEqual(1500);
    expect(data.samples.length).toBeLessThanOrEqual(1500);
  });

  it("reports bounds, start and finish", () => {
    const data = buildRouteMapData(stream(20), null)!;
    expect(data.bounds[0][0]).toBeCloseTo(28, 4);
    expect(data.bounds[1][1]).toBeCloseTo(-26 + 19 * 0.0001, 4);
    expect(data.start).toEqual({ lat: -26, lng: 28 });
    expect(data.finish.lat).toBeCloseTo(-26 + 19 * 0.0001, 6);
  });

  it("flags whether heart rate is available", () => {
    expect(buildRouteMapData(stream(20), null)!.hasHr).toBe(true);
    expect(buildRouteMapData(stream(20, { hr: Array(20).fill(null) }), null)!.hasHr).toBe(false);
  });

  it("keeps at most about 40 kilometre markers", () => {
    const long = stream(3000, { dist: Array.from({ length: 3000 }, (_, i) => i * 40) });
    expect(buildRouteMapData(long, null)!.kmMarkers.length).toBeLessThanOrEqual(40);
  });
});
