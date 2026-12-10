import { distancePoints, timeAtDistance } from "./streams";
import type { Stream } from "./types";

export type BestEffort = {
  label: "1km" | "1mi" | "5km" | "10km" | "longest";
  valueS: number | null;
  valueM: number | null;
};

const TARGETS = [
  ["1km", 1000],
  ["1mi", 1609.344],
  ["5km", 5000],
  ["10km", 10000],
] as const;

/** Fastest window of each standard distance (piecewise-linear time, so the optimum sits at a sample). */
export function computeBestEfforts(s: Stream): BestEffort[] {
  const pts = distancePoints(s);
  if (pts.length < 2) return [];
  const first = pts[0].d;
  const last = pts[pts.length - 1].d;
  const total = last - first;
  if (total <= 0) return [];

  const out: BestEffort[] = [];
  for (const [label, target] of TARGETS) {
    if (total < target) continue;
    let best = Infinity;
    const consider = (startD: number) => {
      if (startD < first - 1e-9 || startD + target > last + 1e-9) return;
      const dur = timeAtDistance(pts, startD + target) - timeAtDistance(pts, startD);
      if (dur > 0 && dur < best) best = dur;
    };
    for (const p of pts) {
      consider(p.d);
      consider(p.d - target);
    }
    if (Number.isFinite(best)) out.push({ label, valueS: best, valueM: null });
  }
  out.push({ label: "longest", valueS: null, valueM: total });
  return out;
}
