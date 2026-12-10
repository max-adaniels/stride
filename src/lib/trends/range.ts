import { assessPeriod } from "./period";
import type { Bucket, BucketUnit, PeriodResult, TrendRun } from "./types";
import { addDays, buildBuckets, daysBetween, localDate, weekStart } from "./weeks";

export type RangeKey = "4w" | "12w" | "1y" | "all";
export type Range = { key: RangeKey; from: string | null };

export const RANGES: { key: RangeKey; label: string }[] = [
  { key: "4w", label: "4 weeks" },
  { key: "12w", label: "12 weeks" },
  { key: "1y", label: "1 year" },
  { key: "all", label: "All" },
];

const WEEKS: Record<Exclude<RangeKey, "all">, number> = { "4w": 4, "12w": 12, "1y": 52 };
/** A span longer than this many weeks is charted by month. */
const MAX_WEEKLY = 53;

/**
 * The range from a `?range=` value; anything unknown is 12 weeks. A range is that many complete
 * weeks plus the current one, so "4 weeks" can reach the 4 complete weeks period coaching needs.
 */
export function parseRange(value: string | undefined, today: string): Range {
  const key: RangeKey = value === "4w" || value === "1y" || value === "all" ? value : "12w";
  if (key === "all") return { key, from: null };
  return { key, from: addDays(weekStart(today), -WEEKS[key] * 7) };
}

export type Trends = {
  range: Range;
  unit: BucketUnit;
  buckets: Bucket[];
  period: PeriodResult;
};

/**
 * Chart buckets and period coaching for a range. Charts start at the later of the range start
 * and the first run's week, so a new owner's year is not mostly empty weeks; no runs, no buckets.
 */
export function buildTrends(
  runs: TrendRun[],
  range: Range,
  opts: { today: string; timeZone: string },
): Trends {
  const { today, timeZone } = opts;
  const dates = runs
    .map((r) => localDate(r.startedAt, timeZone))
    .filter((d) => range.from == null || d >= range.from)
    .sort();
  const periodFrom = range.from ?? weekStart(dates[0] ?? today);
  const period = assessPeriod(runs, { from: periodFrom, today, timeZone });
  if (dates.length === 0) return { range, unit: "week", buckets: [], period };
  const firstWeek = weekStart(dates[0]);
  const from = range.from && range.from > firstWeek ? range.from : firstWeek;
  const unit: BucketUnit = daysBetween(from, today) / 7 > MAX_WEEKLY ? "month" : "week";
  return {
    range,
    unit,
    buckets: buildBuckets(runs, { from, to: today, unit, timeZone, today }),
    period,
  };
}
