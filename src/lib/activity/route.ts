import type { Stream } from "./types";

export type LineString = { type: "LineString"; coordinates: [number, number][] };

type P = [number, number]; // [lng, lat]

function toMetres(points: P[]): P[] {
  const lat0 = (points[0][1] * Math.PI) / 180;
  return points.map(([lng, lat]) => [lng * Math.cos(lat0) * 111320, lat * 110540]);
}

function distToSegment(p: P, a: P, b: P): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function douglasPeucker(xy: P[], eps: number): number[] {
  const keep = new Set<number>([0, xy.length - 1]);
  const stack: [number, number][] = [[0, xy.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop()!;
    let worst = -1;
    let idx = -1;
    for (let i = lo + 1; i < hi; i++) {
      const d = distToSegment(xy[i], xy[lo], xy[hi]);
      if (d > worst) {
        worst = d;
        idx = i;
      }
    }
    if (idx !== -1 && worst > eps) {
      keep.add(idx);
      stack.push([lo, idx], [idx, hi]);
    }
  }
  return [...keep].sort((a, b) => a - b);
}

/** Simplified [lng, lat] LineString of at most `maxPoints` points, or null without GPS. */
export function simplifyRoute(s: Stream, maxPoints = 200): LineString | null {
  const pts: P[] = [];
  for (let i = 0; i < s.t.length; i++) {
    const lat = s.lat[i];
    const lng = s.lng[i];
    if (lat != null && lng != null) pts.push([lng, lat]);
  }
  if (pts.length < 2) return null;
  if (pts.length <= maxPoints) return { type: "LineString", coordinates: pts };

  const xy = toMetres(pts);
  let eps = 1;
  let kept = douglasPeucker(xy, eps);
  while (kept.length > maxPoints) {
    eps *= 1.5;
    kept = douglasPeucker(xy, eps);
  }
  return { type: "LineString", coordinates: kept.map((i) => pts[i]) };
}
