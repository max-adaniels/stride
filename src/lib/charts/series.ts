import { distancePoints } from "@/lib/activity/streams";
import type { Stream } from "@/lib/activity/types";
import { paceFromSpeed } from "@/lib/format";
import { lttb } from "./lttb";

export type ChartMetric = "pace" | "hr" | "alt" | "cad";

export type ChartPoint = {
  distM: number;
  t: number;
  pace: number | null;
  hr: number | null;
  alt: number | null;
  cad: number | null;
  lat: number | null;
  lng: number | null;
};

const DRIVERS: ChartMetric[] = ["pace", "hr", "alt", "cad"];

/** Chart points along cumulative distance, thinned with LTTB to about `target` points. */
export function buildChartPoints(stream: Stream, target = 600): ChartPoint[] {
  const all: ChartPoint[] = distancePoints(stream).map(({ i, t, d }) => ({
    distM: d,
    t,
    pace: paceFromSpeed(stream.spd[i]),
    hr: stream.hr[i],
    alt: stream.alt[i],
    cad: stream.cad[i],
    lat: stream.lat[i],
    lng: stream.lng[i],
  }));
  if (all.length <= target) return all;

  const driver = DRIVERS.find((m) => all.filter((p) => p[m] != null).length >= 2);
  if (!driver) {
    const stride = Math.ceil(all.length / target);
    const picked = all.filter((_, i) => i % stride === 0);
    if (picked[picked.length - 1] !== all[all.length - 1]) picked.push(all[all.length - 1]);
    return picked;
  }
  return lttb(
    all.map((p) => ({ x: p.distM, y: p[driver], p })),
    target,
  ).map((w) => w.p);
}

function distanceAtTime(points: ChartPoint[], t: number): number {
  if (t <= points[0].t) return points[0].distM;
  const last = points[points.length - 1];
  if (t >= last.t) return last.distM;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid].t >= t) hi = mid;
    else lo = mid;
  }
  const a = points[lo];
  const b = points[hi];
  return b.t === a.t ? b.distM : a.distM + ((t - a.t) / (b.t - a.t)) * (b.distM - a.distM);
}

/** Distance ranges (metres) covered by walk segments, for shading behind run/walk charts. */
export function walkingRanges(
  segments: { kind: string; startOffsetS: number; durationS: number }[],
  points: ChartPoint[],
): { x1: number; x2: number }[] {
  if (points.length < 2) return [];
  return segments
    .filter((s) => s.kind === "walk")
    .map((s) => ({
      x1: distanceAtTime(points, s.startOffsetS),
      x2: distanceAtTime(points, s.startOffsetS + s.durationS),
    }))
    .filter((r) => r.x2 > r.x1);
}

/** Y-axis range for a metric: the 2nd to 98th percentile plus padding, so one outlier cannot flatten the chart. */
export function yDomain(points: ChartPoint[], metric: ChartMetric): [number, number] | null {
  const values = points
    .map((p) => p[metric])
    .filter((v): v is number => v != null && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (values.length === 0) return null;
  const at = (q: number) =>
    values[Math.min(values.length - 1, Math.floor(q * (values.length - 1)))];
  const lo = at(0.02);
  const hi = at(0.98);
  const pad = hi > lo ? (hi - lo) * 0.05 : 1;
  return [Math.floor(lo - pad), Math.ceil(hi + pad)];
}
