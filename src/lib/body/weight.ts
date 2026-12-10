import type { Range } from "@/lib/trends/range";
import { addDays, weekStart } from "@/lib/trends/weeks";
import type { BodyEntry } from "./types";

const round1 = (n: number) => Math.round(n * 10) / 10;
const oldestFirst = (entries: BodyEntry[]) =>
  [...entries].sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));

/** For each entry date, the mean weight of entries on that day and the 6 days before it. */
export function sevenDayAverage(entries: BodyEntry[]): { date: string; average: number }[] {
  const sorted = oldestFirst(entries);
  return sorted.map((entry) => {
    const from = addDays(entry.measuredOn, -6);
    const window = sorted.filter((e) => e.measuredOn >= from && e.measuredOn <= entry.measuredOn);
    const sum = window.reduce((s, e) => s + e.weightKg, 0);
    return { date: entry.measuredOn, average: round1(sum / window.length) };
  });
}

/**
 * Chart rows for a range (one per entry, oldest first), the latest weight in the range and the
 * change from the first to the latest weight in it. Averages use entries before the range too.
 */
export function weightSeries(
  entries: BodyEntry[],
  range: Range,
): {
  rows: { date: string; weight: number; average: number }[];
  latest: number | null;
  change: number | null;
} {
  const averages = new Map(sevenDayAverage(entries).map((a) => [a.date, a.average]));
  const rows = oldestFirst(entries)
    .filter((e) => range.from == null || e.measuredOn >= range.from)
    .map((e) => ({ date: e.measuredOn, weight: e.weightKg, average: averages.get(e.measuredOn)! }));
  const latest = rows.at(-1)?.weight ?? null;
  const change = rows.length >= 2 ? round1(latest! - rows[0].weight) : null;
  return { rows, latest, change };
}

/** The plain mean weight of each Monday week, null for weeks without an entry. */
export function weeklyMeanWeight(entries: BodyEntry[], weekStarts: string[]): (number | null)[] {
  const byWeek = new Map<string, number[]>();
  for (const e of entries) {
    const w = weekStart(e.measuredOn);
    byWeek.set(w, [...(byWeek.get(w) ?? []), e.weightKg]);
  }
  return weekStarts.map((w) => {
    const values = byWeek.get(w);
    return values ? round1(values.reduce((s, v) => s + v, 0) / values.length) : null;
  });
}

/** The newest logged resting heart rate, when it differs from the one in Settings. */
export function restingHrSuggestion(
  entries: BodyEntry[],
  current: number | null,
): { entryId: string; value: number } | null {
  const newest = oldestFirst(entries)
    .reverse()
    .find((e) => e.restingHr != null);
  if (!newest || newest.restingHr === current) return null;
  return { entryId: newest.id, value: newest.restingHr! };
}
