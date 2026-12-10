import { haversineM } from "@/lib/activity/geo";
import type { Stream } from "@/lib/activity/types";

/** A circle whose part of any route is hidden on maps and thumbnails. */
export type PrivacyZone = { id: string; label: string; lat: number; lng: number; radiusM: number };

type LngLat = [number, number];

const M_PER_DEG = 6371000 * (Math.PI / 180); // same Earth radius as haversineM
const EPS = 1e-9;

export function insideAnyZone(lat: number, lng: number, zones: PrivacyZone[]): boolean {
  return zones.some((z) => haversineM(z.lat, z.lng, lat, lng) <= z.radiusM);
}

/**
 * The parts of the straight segment a→b (as [from, to] fractions of it) outside every zone.
 * Each segment is projected into local metres around `a`, cut where it crosses a circle, and
 * every piece is classified by its midpoint, so a segment with both ends outside is still cut
 * where it passes through a zone.
 */
function outsideIntervals(a: LngLat, b: LngLat, zones: PrivacyZone[]): [number, number][] {
  const cos = Math.cos((a[1] * Math.PI) / 180);
  const toXY = ([lng, lat]: LngLat) => [(lng - a[0]) * M_PER_DEG * cos, (lat - a[1]) * M_PER_DEG];
  const [dx, dy] = toXY(b);
  const cuts = [0, 1];
  for (const z of zones) {
    const [cx, cy] = toXY([z.lng, z.lat]);
    // |t·d − c|² = r²  →  (d·d)t² − 2(d·c)t + (c·c − r²) = 0
    const A = dx * dx + dy * dy;
    if (A === 0) continue;
    const B = -2 * (dx * cx + dy * cy);
    const C = cx * cx + cy * cy - z.radiusM * z.radiusM;
    const disc = B * B - 4 * A * C;
    if (disc < 0) continue;
    for (const t of [(-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A)])
      if (t > EPS && t < 1 - EPS) cuts.push(t);
  }
  cuts.sort((x, y) => x - y);

  const out: [number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [t0, t1] = [cuts[i], cuts[i + 1]];
    if (t1 - t0 < EPS) continue;
    const m = (t0 + t1) / 2;
    if (insideAnyZone(a[1] + (b[1] - a[1]) * m, a[0] + (b[0] - a[0]) * m, zones)) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last[1] - t0) < EPS) last[1] = t1;
    else out.push([t0, t1]);
  }
  return out;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/**
 * The stream with every part inside a zone hidden, for the run map. Visible samples are kept,
 * a sample is added on the zone edge wherever the route crosses it (all values interpolated),
 * and each hidden stretch becomes one sample with no position, which breaks the drawn line.
 * Distances, times and the other values stay correct, so charts and km numbering are unchanged.
 */
export function maskStream(stream: Stream, zones: PrivacyZone[]): Stream {
  if (zones.length === 0) return stream;
  const keys = ["t", "lat", "lng", "dist", "alt", "hr", "cad", "spd"] as const;
  const out = Object.fromEntries(keys.map((k) => [k, [] as (number | null)[]])) as {
    [K in (typeof keys)[number]]: (number | null)[];
  };
  const n = stream.t.length;
  const at = (k: (typeof keys)[number], i: number, f: number): number | null => {
    const a = stream[k][i];
    if (f === 0) return a;
    const b = stream[k][i + 1];
    return a == null || b == null ? null : lerp(a, b, f);
  };
  let lastHidden = false;
  const emit = (i: number, f: number, hide: boolean) => {
    for (const k of keys) out[k].push(hide && (k === "lat" || k === "lng") ? null : at(k, i, f));
    lastHidden = hide;
  };
  const pos = (i: number): LngLat | null =>
    stream.lat[i] != null && stream.lng[i] != null ? [stream.lng[i]!, stream.lat[i]!] : null;

  for (let i = 0; i < n; i++) {
    const p = pos(i);
    if (!p) {
      emit(i, 0, false); // no GPS here: copied as it is (already has no position)
      continue;
    }
    if (!insideAnyZone(p[1], p[0], zones)) emit(i, 0, false);
    else if (!lastHidden) emit(i, 0, true);

    const q = i + 1 < n ? pos(i + 1) : null;
    if (!q) continue;
    // Walk the segment: visible intervals add edge points, the gaps between them one hidden sample.
    const visible = outsideIntervals(p, q, zones);
    let cursor = 0;
    for (const [t0, t1] of visible) {
      if (t0 > cursor + EPS && !lastHidden) emit(i, (cursor + t0) / 2, true);
      if (t0 > EPS) emit(i, t0, false); // entering the visible part on an edge
      if (t1 < 1 - EPS) emit(i, t1, false); // leaving it on an edge
      cursor = t1;
    }
    if (cursor < 1 - EPS && !lastHidden) emit(i, (cursor + 1) / 2, true);
  }
  return out as Stream;
}

/** The pieces of a [lng, lat] line outside every zone, each with at least 2 points. */
export function clipLine(coords: LngLat[], zones: PrivacyZone[]): LngLat[][] {
  if (zones.length === 0) return coords.length >= 2 ? [coords] : [];
  const pieces: LngLat[][] = [];
  let current: LngLat[] | null = null;
  const point = (a: LngLat, b: LngLat, f: number): LngLat => [
    lerp(a[0], b[0], f),
    lerp(a[1], b[1], f),
  ];
  for (let i = 0; i + 1 < coords.length; i++) {
    const [a, b] = [coords[i], coords[i + 1]];
    const visible = outsideIntervals(a, b, zones);
    for (const [t0, t1] of visible) {
      if (!current || t0 > EPS) {
        current = [point(a, b, t0)];
        pieces.push(current);
      }
      current.push(point(a, b, t1));
      if (t1 < 1 - EPS) current = null;
    }
    if (visible.length === 0) current = null;
  }
  return pieces.filter(
    (p) => p.length >= 2 && p.some(([lng, lat]) => lng !== p[0][0] || lat !== p[0][1]),
  );
}

/** Thumbnail pieces from a stored GeoJSON LineString; [] when there is no usable line. */
export function routePieces(route: unknown, zones: PrivacyZone[]): LngLat[][] {
  const r = route as { type?: unknown; coordinates?: unknown } | null;
  if (r?.type !== "LineString" || !Array.isArray(r.coordinates)) return [];
  const coords = r.coordinates.filter(
    (c): c is LngLat => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]),
  );
  return coords.length >= 2 ? clipLine(coords, zones) : [];
}
