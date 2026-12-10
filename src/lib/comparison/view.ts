import { formatDuration } from "@/lib/format";
import { bestOf, compareTo, lastFive } from "./compare";
import type { EarlierBests, History } from "./load";
import { isSameRoute } from "./match";
import type { Aggregate, BestLabel, MetricRow, RunSummary } from "./types";

export type NewBest = { label: BestLabel; value: number; previous: number | null };

export type ComparisonView = {
  /** This run's moving time, for the same-route line. */
  selfMovingS: number;
  similarCount: number;
  recent: { run: RunSummary; rows: MetricRow[] } | null;
  best: { run: RunSummary; rows: MetricRow[] } | null;
  lastFive: { aggregate: Aggregate; rows: MetricRow[] } | null;
  route: { recent: RunSummary; fastest: RunSummary; count: number } | null;
  personalBests: NewBest[];
};

const LABEL_ORDER: BestLabel[] = ["1km", "1mi", "5km", "10km", "longest"];

export const BEST_NAME: Record<BestLabel, string> = {
  "1km": "1 km",
  "1mi": "1 mile",
  "5km": "5 km",
  "10km": "10 km",
  longest: "longest run",
};

/** A time as m:ss (h:mm:ss over an hour); the longest run as km. */
export function formatBest(label: BestLabel, value: number): string {
  return label === "longest" ? `${(value / 1000).toFixed(2)} km` : formatDuration(value);
}

/**
 * Bests in this run strictly better than every earlier running run: faster for timed distances,
 * further for "longest". A distance never run before counts. Nothing on the first run ever.
 */
export function newBests(
  own: EarlierBests,
  earlier: EarlierBests,
  hasEarlierRun: boolean,
): NewBest[] {
  if (!hasEarlierRun) return [];
  const out: NewBest[] = [];
  for (const label of LABEL_ORDER) {
    const value = own[label];
    if (value == null) continue;
    const previous = earlier[label] ?? null;
    const better = previous == null || (label === "longest" ? value > previous : value < previous);
    if (better) out.push({ label, value, previous });
  }
  return out;
}

/** Everything the run page's comparison panel shows. */
export function buildComparisonView(
  self: RunSummary,
  history: History,
  ownBests: EarlierBests,
): ComparisonView {
  const { similar } = history;
  const recent = similar[0] ?? null;
  const best = bestOf(similar);
  const usual = lastFive(similar);
  const route = similar.filter((r) => isSameRoute(self, r));
  const fastest = route.reduce<RunSummary | null>(
    (f, r) => (f == null || r.movingS < f.movingS ? r : f),
    null,
  );
  return {
    selfMovingS: self.movingS,
    similarCount: similar.length,
    recent: recent && { run: recent, rows: compareTo(self, recent) },
    best: best && { run: best, rows: compareTo(self, best) },
    lastFive: usual && { aggregate: usual, rows: compareTo(self, usual) },
    route: route.length && fastest ? { recent: route[0], fastest, count: route.length } : null,
    personalBests: newBests(ownBests, history.earlierBests, history.hasEarlierRun),
  };
}
