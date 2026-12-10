import { distancePoints, timeAtDistance } from "./streams";
import type { Stream } from "./types";

export type Split = {
  index: number;
  distanceM: number;
  durationS: number;
  paceSPerKm: number;
  avgHr: number | null;
  avgCadenceSpm: number | null;
  elevationChangeM: number | null;
};

const SPLIT_M = 1000;
const MIN_PARTIAL_M = 50;

function mean(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x != null);
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
}

function altitudeAt(s: Stream, t: number): number | null {
  let prev: [number, number] | null = null;
  for (let i = 0; i < s.t.length; i++) {
    const a = s.alt[i];
    if (a == null) continue;
    if (s.t[i] >= t) {
      if (!prev || s.t[i] === prev[0]) return a;
      return prev[1] + ((t - prev[0]) / (s.t[i] - prev[0])) * (a - prev[1]);
    }
    prev = [s.t[i], a];
  }
  return prev ? prev[1] : null;
}

/** Per-kilometre splits found by interpolating time at each distance mark; the last may be partial. */
export function computeSplits(s: Stream): Split[] {
  const pts = distancePoints(s);
  if (pts.length < 2) return [];
  const start = pts[0].d;
  const total = pts[pts.length - 1].d - start;
  if (total <= 0) return [];

  const bounds: number[] = [0];
  for (let k = 1; k * SPLIT_M <= total; k++) bounds.push(k * SPLIT_M);
  if (total - bounds[bounds.length - 1] >= MIN_PARTIAL_M) bounds.push(total);

  const splits: Split[] = [];
  for (let k = 0; k + 1 < bounds.length; k++) {
    const a = start + bounds[k];
    const b = start + bounds[k + 1];
    const t0 = timeAtDistance(pts, a);
    const t1 = timeAtDistance(pts, b);
    const durationS = t1 - t0;
    if (durationS <= 0) continue;
    const last = k + 2 === bounds.length;
    const inside = pts.filter((p) => p.d >= a && (last ? p.d <= b : p.d < b));
    const alt0 = altitudeAt(s, t0);
    const alt1 = altitudeAt(s, t1);
    splits.push({
      index: splits.length + 1,
      distanceM: b - a,
      durationS,
      paceSPerKm: durationS / ((b - a) / 1000),
      avgHr: mean(inside.map((p) => s.hr[p.i])),
      avgCadenceSpm: mean(inside.map((p) => s.cad[p.i])),
      elevationChangeM: alt0 != null && alt1 != null ? alt1 - alt0 : null,
    });
  }
  return splits;
}
