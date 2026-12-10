import { addDays, weekStart } from "./weeks";

export type WeeklyStreak = { weeks: number; runsThisWeek: number };
export type FlameSize = "none" | "small" | "medium" | "large";

/**
 * Consecutive Monday weeks with at least one run, ending this week, or last week while this week
 * has no run yet. `dates` holds one local date per run (repeats count as separate runs).
 */
export function weeklyStreak(dates: string[], today: string): WeeklyStreak {
  const thisWeek = weekStart(today);
  const past = dates.filter((d) => d <= today);
  const weeks = new Set(past.map(weekStart));
  const runsThisWeek = past.filter((d) => d >= thisWeek).length;
  let week = weeks.has(thisWeek) ? thisWeek : addDays(thisWeek, -7);
  let count = 0;
  while (weeks.has(week)) {
    count += 1;
    week = addDays(week, -7);
  }
  return { weeks: count, runsThisWeek };
}

/** The flame grows with this week's runs: 3 a week is "Consistent training" (rule T1). */
export function flameSize(runsThisWeek: number): FlameSize {
  if (runsThisWeek <= 0) return "none";
  if (runsThisWeek === 1) return "small";
  if (runsThisWeek === 2) return "medium";
  return "large";
}
