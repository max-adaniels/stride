import { describe, expect, it } from "vitest";
import type { Stream } from "@/lib/activity/types";
import { haversineM } from "@/lib/activity/geo";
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

describe("buildRouteMapData with privacy zones", () => {
  const HOME = { id: "z", label: "Home", lat: 0, lng: 0, radiusM: 300 };
  const away = (lat: number, lng: number) => haversineM(0, 0, lat, lng);

  /** Starts at home, runs 2.2 km east and comes back home: n samples each way. */
  function outAndBack(n = 100): Stream {
    const out = Array.from({ length: n }, (_, i) => (0.02 * i) / (n - 1));
    const lng = [...out, ...out.slice(0, -1).reverse()];
    const dist = [0];
    for (let i = 1; i < lng.length; i++)
      dist.push(dist[i - 1] + haversineM(0, lng[i - 1], 0, lng[i]));
    return {
      t: dist.map((d) => d / 3),
      lat: lng.map((_, i) => (i < n ? 0 : 0.0001)),
      lng,
      dist,
      alt: lng.map(() => null),
      hr: lng.map(() => 150),
      cad: lng.map(() => null),
      spd: lng.map(() => 3),
    };
  }

  it("hides the line, start, finish, markers, samples and bounds inside zones", () => {
    const d = buildRouteMapData(outAndBack(), null, 1500, [HOME])!;
    const pts: [number, number][] = [
      [d.start.lat, d.start.lng],
      [d.finish.lat, d.finish.lng],
      ...d.kmMarkers.map((m) => [m.lat, m.lng] as [number, number]),
      ...d.samples.map((s) => [s.lat, s.lng] as [number, number]),
      ...d.collection.features.flatMap((f) =>
        f.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]),
      ),
      ...d.lines.flatMap((l) => l.coordinates.map(([lng, lat]) => [lat, lng] as [number, number])),
    ];
    for (const [lat, lng] of pts) expect(away(lat, lng)).toBeGreaterThanOrEqual(299.5);
    // Bounds hug the visible route: the west edge is the zone edge, not home.
    expect(away(0, d.bounds[0][0])).toBeGreaterThanOrEqual(299.5);
    expect(Math.abs(away(d.start.lat, d.start.lng) - 300)).toBeLessThan(1);
    expect(Math.abs(away(d.finish.lat, d.finish.lng) - 300)).toBeLessThan(1);
  });

  it("never bridges a zone after thinning", () => {
    const s = outAndBack(250);
    const d = buildRouteMapData(s, null, 10, [{ ...HOME, lng: 0.01 }])!;
    for (const f of d.collection.features) {
      const [[lng1, lat1], [lng2, lat2]] = f.geometry.coordinates;
      for (let k = 0; k <= 20; k++) {
        const t = k / 20;
        expect(
          haversineM(0, 0.01, lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t),
        ).toBeGreaterThanOrEqual(290);
      }
    }
  });

  it("is unchanged without privacy zones", () => {
    expect(buildRouteMapData(stream(50), null, 1500, [])).toEqual(
      buildRouteMapData(stream(50), null),
    );
  });

  it("returns null when the whole route is inside a zone", () => {
    const s = outAndBack(20);
    expect(
      buildRouteMapData(s, null, 1500, [{ ...HOME, radiusM: 1000, lng: 0.005 }]),
    ).not.toBeNull();
    expect(
      buildRouteMapData(s, null, 1500, [
        { ...HOME, radiusM: 1000, lng: 0.005 },
        { ...HOME, id: "z2", radiusM: 1000, lng: 0.015 },
      ]),
    ).toBeNull();
  });

  it("never puts a km marker inside a zone when a distance is missing", () => {
    // East-west every ~11 m through the zone; km 2 falls at the zone centre.
    const n = 201;
    const lng = Array.from({ length: n }, (_, i) => -0.01 + (0.02 * i) / (n - 1));
    const dist: (number | null)[] = lng.map((x) => haversineM(0, -0.01, 0, x) + 2000 - 1113.2);
    const firstInside = lng.findIndex((x) => haversineM(0, 0, 0, x) <= 300);
    dist[firstInside] = null;
    const s: Stream = {
      t: lng.map((_, i) => i),
      lat: lng.map(() => 0),
      lng,
      dist,
      alt: lng.map(() => null),
      hr: lng.map(() => 150),
      cad: lng.map(() => null),
      spd: lng.map(() => 3),
    };
    const d = buildRouteMapData(s, null, 1500, [HOME])!;
    expect(d.kmMarkers.map((m) => m.km)).not.toContain(2);
    for (const m of d.kmMarkers) expect(away(m.lat, m.lng)).toBeGreaterThan(300);
  });
});
