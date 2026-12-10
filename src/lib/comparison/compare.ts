import { COMPARISON } from "@/lib/analysis/config";
import { paceOf } from "./match";
import type { Aggregate, MetricRow, RunSummary } from "./types";

const NOT_RECORDED = "not recorded";
export const NORMAL = "within normal variation";

/** Mean of `value` weighted by moving time over runs where it is known; null if none. */
function weighted(runs: RunSummary[], value: (r: RunSummary) => number | null): number | null {
  let sum = 0;
  let weight = 0;
  for (const r of runs) {
    const v = value(r);
    if (v == null || !(r.movingS > 0)) continue;
    sum += v * r.movingS;
    weight += r.movingS;
  }
  return weight > 0 ? sum / weight : null;
}

/** The five most recent similar runs (input most recent first) as one; null under two runs. */
export function lastFive(similar: RunSummary[]): Aggregate | null {
  const runs = similar.filter((r) => paceOf(r) != null).slice(0, COMPARISON.lastN);
  if (runs.length < COMPARISON.minSimilar) return null;
  const time = runs.reduce((s, r) => s + r.movingS, 0);
  const dist = runs.reduce((s, r) => s + r.distanceM, 0);
  const shares = runs.filter((r) => r.running).map((r) => r.running!.sharePercent);
  return {
    count: runs.length,
    paceSPerKm: time / (dist / 1000),
    avgHr: weighted(runs, (r) => r.avgHr),
    avgCadenceSpm: weighted(runs, (r) => r.avgCadenceSpm),
    runningSharePercent: shares.length ? shares.reduce((s, v) => s + v, 0) / shares.length : null,
  };
}

/** The earlier similar run with the fastest pace. */
export function bestOf(similar: RunSummary[]): RunSummary | null {
  let best: RunSummary | null = null;
  for (const r of similar) {
    const p = paceOf(r);
    if (p != null && (best == null || p < paceOf(best)!)) best = r;
  }
  return best;
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** "2.8% faster", "2.8% slower", or normal variation for a change of 2 percent or less. */
export function describePaceChange(thisPace: number, otherPace: number): string {
  const change = (thisPace - otherPace) / otherPace;
  if (Math.abs(change) <= COMPARISON.paceNoise + 1e-9) return NORMAL;
  return `${oneDecimal(Math.abs(change) * 100)}% ${change < 0 ? "faster" : "slower"}`;
}

/** "4 bpm higher", "4 bpm lower", or normal variation for 3 bpm or less. */
export function describeHrChange(thisHr: number, otherHr: number): string {
  const diff = Math.round(thisHr - otherHr);
  if (Math.abs(diff) <= COMPARISON.hrNoiseBpm) return NORMAL;
  return `${Math.abs(diff)} bpm ${diff > 0 ? "higher" : "lower"}`;
}

/** Metres per heartbeat; higher is better. */
export function efficiency(
  distanceM: number,
  movingS: number,
  avgHr: number | null,
): number | null {
  if (avgHr == null || !(avgHr > 0) || !(movingS > 0)) return null;
  return distanceM / (avgHr * (movingS / 60));
}

function row(
  metric: MetricRow["metric"],
  a: number | null,
  b: number | null,
  text: (a: number, b: number) => string,
): MetricRow {
  return {
    metric,
    thisValue: a,
    otherValue: b,
    text: a == null || b == null ? NOT_RECORDED : text(a, b),
  };
}

function plainChange(a: number, b: number, unit: string, noise: number): string {
  const diff = oneDecimal(a - b);
  if (Math.abs(diff) <= noise) return NORMAL;
  return `${Math.abs(diff)}${unit} ${diff > 0 ? "higher" : "lower"}`;
}

function relativeChange(a: number, b: number): string {
  const change = (a - b) / b;
  if (Math.abs(change) <= COMPARISON.paceNoise + 1e-9) return NORMAL;
  return `${oneDecimal(Math.abs(change) * 100)}% ${change > 0 ? "higher" : "lower"}`;
}

function isAggregate(o: RunSummary | Aggregate): o is Aggregate {
  return "count" in o;
}

/** Metric-by-metric comparison of a run with one earlier run or with the last-five average. */
export function compareTo(target: RunSummary, other: RunSummary | Aggregate): MetricRow[] {
  const agg = isAggregate(other);
  const otherPace = agg ? other.paceSPerKm : paceOf(other);
  const otherEff = agg ? null : efficiency(other.distanceM, other.movingS, other.avgHr);
  const rows: MetricRow[] = [row("pace", paceOf(target), otherPace, describePaceChange)];
  if (!agg) {
    rows.push(
      row(
        "time",
        target.movingS > 0 ? target.movingS : null,
        other.movingS > 0 ? other.movingS : null,
        (a, b) =>
          a === b
            ? "same time"
            : `${Math.round(Math.abs(a - b))} s ${a < b ? "shorter" : "longer"}`,
      ),
    );
  }
  rows.push(row("heartRate", target.avgHr, other.avgHr, describeHrChange));
  if (!agg) {
    rows.push(
      row(
        "efficiency",
        efficiency(target.distanceM, target.movingS, target.avgHr),
        otherEff,
        relativeChange,
      ),
    );
  }
  rows.push(
    row("cadence", target.avgCadenceSpm, other.avgCadenceSpm, (a, b) =>
      plainChange(a, b, " spm", 2),
    ),
  );

  if (target.isRunWalk) {
    const mine = target.running;
    if (agg) {
      rows.push(
        row("runningShare", mine?.sharePercent ?? null, other.runningSharePercent, (a, b) =>
          plainChange(a, b, " points", COMPARISON.runShareChangePoints - 1e-9),
        ),
      );
    } else {
      const theirs = other.running;
      rows.push(
        row(
          "runningPace",
          mine?.paceSPerKm ?? null,
          theirs?.paceSPerKm ?? null,
          describePaceChange,
        ),
        row("runningShare", mine?.sharePercent ?? null, theirs?.sharePercent ?? null, (a, b) =>
          plainChange(a, b, " points", COMPARISON.runShareChangePoints - 1e-9),
        ),
        row("runningHr", mine?.avgHr ?? null, theirs?.avgHr ?? null, describeHrChange),
      );
    }
  }
  return rows;
}
