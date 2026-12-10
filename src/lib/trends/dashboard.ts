import type { Bucket, TrendRun } from "./types";
import { addDays, buildBuckets, daysBetween, localDate, weekStart } from "./weeks";

export const DASHBOARD_WEEKS = 8;

export type DashboardNumbers = {
  thisWeek: Bucket;
  lastWeek: Bucket;
  /** The last 8 weeks, oldest first, ending with this week. */
  weeks: Bucket[];
  /** Days in a row with a run, ending today or yesterday; 0 otherwise. */
  streakDays: number;
  /** Whole days since the last run (0 when there was a run today); null with no runs. */
  restDays: number | null;
};

/** First day of the Dashboard's 8 weeks, for loading only the runs it needs. */
export function dashboardFrom(today: string): string {
  return addDays(weekStart(today), -(DASHBOARD_WEEKS - 1) * 7);
}

export function buildDashboard(
  runs: TrendRun[],
  opts: {
    today: string;
    timeZone: string;
    /** Start of the latest run of all, which may be older than the runs given. */
    lastRunAt?: string | null;
  },
): DashboardNumbers {
  const { today, timeZone } = opts;
  const weeks = buildBuckets(runs, {
    from: dashboardFrom(today),
    to: today,
    unit: "week",
    timeZone,
    today,
  });
  const dates = [...new Set(runs.map((r) => localDate(r.startedAt, timeZone)))]
    .filter((d) => d <= today)
    .sort();
  const latest = opts.lastRunAt ? localDate(opts.lastRunAt, timeZone) : null;
  const inWeeks = dates.at(-1) ?? null;
  const last = latest && (!inWeeks || latest > inWeeks) ? latest : inWeeks;
  const restDays = last ? daysBetween(last, today) : null;
  let streakDays = 0;
  if (last && restDays != null && restDays <= 1) {
    streakDays = 1;
    for (let i = dates.length - 1; i > 0 && daysBetween(dates[i - 1], dates[i]) === 1; i--) {
      streakDays += 1;
    }
  }
  return {
    thisWeek: weeks[weeks.length - 1],
    lastWeek: weeks[weeks.length - 2],
    weeks,
    streakDays,
    restDays,
  };
}
