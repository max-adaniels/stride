import { MAX_SAMPLES, type Stream } from "./types";

/** Thin a stream to at most `max` samples by uniform stride, always keeping the first and last. */
export function capSamples(s: Stream, max: number = MAX_SAMPLES): Stream {
  const n = s.t.length;
  if (n <= max) return s;
  const stride = Math.ceil(n / max);
  const idx: number[] = [];
  for (let i = 0; i < n; i += stride) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  const pick = <T>(a: T[]) => idx.map((i) => a[i]);
  return {
    t: pick(s.t),
    lat: pick(s.lat),
    lng: pick(s.lng),
    dist: pick(s.dist),
    alt: pick(s.alt),
    hr: pick(s.hr),
    cad: pick(s.cad),
    spd: pick(s.spd),
  };
}

export type DistPoint = { i: number; t: number; d: number };

/** Samples that carry a distance, made non-decreasing so interpolation stays well defined. */
export function distancePoints(s: Stream): DistPoint[] {
  const out: DistPoint[] = [];
  let max = -Infinity;
  for (let i = 0; i < s.t.length; i++) {
    const d = s.dist[i];
    if (d == null || !Number.isFinite(d)) continue;
    max = Math.max(max, d);
    out.push({ i, t: s.t[i], d: max });
  }
  return out;
}

/** Time at which the cumulative distance first reaches `d`, linearly interpolated. */
export function timeAtDistance(points: DistPoint[], d: number): number {
  if (d <= points[0].d) return points[0].t;
  let lo = 0;
  let hi = points.length - 1;
  if (d >= points[hi].d) return points[hi].t;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].d >= d) hi = mid;
    else lo = mid;
  }
  const a = points[lo];
  const b = points[hi];
  return b.d === a.d ? b.t : a.t + ((d - a.d) / (b.d - a.d)) * (b.t - a.t);
}
