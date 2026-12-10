import { PERIOD } from "@/lib/analysis/config";
import type { PeriodFinding, PeriodResult, TrendRun } from "./types";
import { addDays, buildBuckets, daysBetween, localDate, runEfficiency, weekStart } from "./weeks";

const round1 = (x: number) => Math.round(x * 10) / 10;
const km = (m: number) => `${round1(m / 1000)} km`;

/** "2 Nov" for a YYYY-MM-DD date. */
function dayText(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;

function t1(runs: TrendRun[], dates: string[], weeks: number, lastDay: string): PeriodFinding[] {
  const { problemUnder, strengthFrom, maxGapDays, priority, gapPriority } = PERIOD.T1;
  const average = runs.length / weeks;
  // Rounded down, so the number shown never reads as past a threshold it did not reach.
  const perWeek = Math.floor(average * 10) / 10;
  const evidence = { runsPerWeek: perWeek, weeks };
  const explanation = `You averaged ${perWeek} runs a week over ${weeks} weeks.`;
  const out: PeriodFinding[] = [];
  if (average < problemUnder) {
    out.push({
      code: "T1",
      kind: "problem",
      title: "Fewer than 2 runs a week",
      explanation,
      suggestion: "Aim for a pattern you can keep, such as 3 short runs a week on set days.",
      evidence,
      priority,
    });
  } else if (average >= strengthFrom) {
    out.push({
      code: "T1",
      kind: "strength",
      title: "Consistent training",
      explanation,
      suggestion: null,
      evidence,
      priority,
    });
  } else {
    out.push({
      code: "T1",
      kind: "ok",
      title: "About 2 runs a week",
      explanation,
      suggestion: "A third short run each week would build consistency.",
      evidence,
      priority,
    });
  }
  // Gaps between runs, and from the last run to the end of the last complete week.
  let gap = { days: 0, from: "", to: "", open: false };
  const ends = [...dates, lastDay];
  for (let i = 1; i < ends.length; i++) {
    const d = daysBetween(ends[i - 1], ends[i]);
    if (d > gap.days)
      gap = { days: d, from: ends[i - 1], to: ends[i], open: i === ends.length - 1 };
  }
  if (gap.days > maxGapDays) {
    const said = gap.open
      ? `You have not run since ${dayText(gap.from)}: ${gap.days} days by the end of last week.`
      : `From ${dayText(gap.from)} to ${dayText(gap.to)} you went ${gap.days} days without a run.`;
    out.push({
      code: "T1",
      kind: "watch",
      title: gap.open ? `No run for ${gap.days} days` : `${gap.days} days between runs`,
      explanation: `${said} Long breaks cost some of the fitness you built.`,
      suggestion: "If a week gets busy, fit in one short easy run so gaps stay under a week.",
      evidence: { longestGapDays: gap.days },
      priority: gapPriority,
    });
  }
  return out;
}

function t2(weekDistances: number[]): PeriodFinding | string {
  const { previousWeeks, problemOver, watchOver, strengthWithin, priority } = PERIOD.T2;
  if (weekDistances.length < previousWeeks + 1) {
    return `needs ${previousWeeks + 1} complete weeks, has ${weekDistances.length}`;
  }
  const latest = weekDistances[weekDistances.length - 1];
  const previous = mean(weekDistances.slice(-previousWeeks - 1, -1));
  if (!(previous > 0)) return `no runs in the ${previousWeeks} weeks before last week`;
  const change = latest / previous - 1;
  const changePercent = Math.round(change * 100);
  const evidence = {
    latestWeekM: Math.round(latest),
    previousAverageM: Math.round(previous),
    changePercent,
  };
  const more = `Last week you ran ${km(latest)}, ${Math.abs(changePercent)}% ${change >= 0 ? "more" : "less"} than your average of ${km(previous)} over the ${previousWeeks} weeks before.`;
  const base = { code: "T2" as const, evidence, priority };
  if (change > problemOver) {
    return {
      ...base,
      kind: "problem",
      title: "Big jump in weekly distance",
      explanation: more,
      suggestion: "Hold or cut back next week so your body can adapt.",
    };
  }
  if (change > watchOver) {
    return {
      ...base,
      kind: "watch",
      title: "Weekly distance rising fast",
      explanation: more,
      suggestion: "Keep next week at about this distance before adding more.",
    };
  }
  if (Math.abs(change) <= strengthWithin) {
    return {
      ...base,
      kind: "strength",
      title: "Steady weekly distance",
      explanation: `Last week's ${km(latest)} is within ${Math.round(strengthWithin * 100)}% of your average of ${km(previous)} over the ${previousWeeks} weeks before.`,
      suggestion: null,
    };
  }
  return {
    ...base,
    kind: "ok",
    title: change > 0 ? "Weekly distance going up" : "A lighter week",
    explanation: more,
    suggestion: null,
  };
}

function t3(runs: TrendRun[]): PeriodFinding | string {
  const { problemUnder, strengthFrom, minRuns, priority } = PERIOD.T3;
  const withZones = runs.filter((r) => r.zoneSeconds && r.zoneSeconds.some((s) => s > 0));
  if (withZones.length < minRuns) {
    return `${withZones.length} of ${minRuns} runs needed have heart-rate zones`;
  }
  let easy = 0;
  let total = 0;
  for (const r of withZones) {
    const z = r.zoneSeconds as number[];
    easy += (z[0] ?? 0) + (z[1] ?? 0);
    total += z.slice(0, 5).reduce((a, s) => a + s, 0);
  }
  const share = easy / total;
  const easyPercent = Math.round(share * 100);
  const evidence = { easyPercent, runs: withZones.length };
  const base = { code: "T3" as const, evidence, priority };
  const said = `${easyPercent}% of your session time was in heart-rate zones 1 and 2.`;
  if (share < problemUnder) {
    return {
      ...base,
      kind: "problem",
      title: "Too much of your running is hard",
      explanation: `Only ${said} Most training should be easy so you can recover and build.`,
      suggestion:
        "Make easy days easier: slow down or walk more so most of your time stays in zones 1 and 2.",
    };
  }
  if (share >= strengthFrom) {
    return {
      ...base,
      kind: "strength",
      title: "Good easy/hard balance",
      explanation: said,
      suggestion: null,
    };
  }
  return {
    ...base,
    kind: "ok",
    title: "Easy/hard balance close to target",
    explanation: `${said} The target is ${Math.round(strengthFrom * 100)}% or more.`,
    suggestion: "Make easy days a little easier.",
  };
}

function t4(
  runs: TrendRun[],
  lastWeek: string,
  completeWeeks: number,
  timeZone: string,
): PeriodFinding | string {
  const { weeks, change: threshold, minRunsPerHalf, priority } = PERIOD.T4;
  if (completeWeeks < weeks) return `needs ${weeks} complete weeks, has ${completeWeeks}`;
  const half = weeks / 2;
  const laterFrom = addDays(lastWeek, -(half - 1) * 7);
  const earlierFrom = addDays(lastWeek, -(weeks - 1) * 7);
  const effs = (from: string, to: string) =>
    runs
      .filter((r) => {
        const w = weekStart(localDate(r.startedAt, timeZone));
        return w >= from && w <= to;
      })
      .map(runEfficiency)
      .filter((e): e is number => e != null);
  const earlier = effs(earlierFrom, addDays(laterFrom, -7));
  const later = effs(laterFrom, lastWeek);
  if (earlier.length < minRunsPerHalf || later.length < minRunsPerHalf) {
    return `needs ${minRunsPerHalf} runs with heart rate in each ${half}-week half`;
  }
  const before = mean(earlier);
  const now = mean(later);
  const change = now / before - 1;
  const changePercent = round1(change * 100);
  const evidence = {
    earlierMetresPerBeat: Math.round(before * 1000) / 1000,
    laterMetresPerBeat: Math.round(now * 1000) / 1000,
    changePercent,
  };
  const base = { code: "T4" as const, evidence, priority };
  const span = `the ${half} weeks before`;
  if (change > threshold) {
    return {
      ...base,
      kind: "strength",
      title: "Running more efficiently",
      explanation: `In the last ${half} weeks you covered ${changePercent}% more ground per heartbeat than in ${span}. Your aerobic fitness is improving.`,
      suggestion: null,
    };
  }
  if (change < -threshold) {
    return {
      ...base,
      kind: "watch",
      title: "Efficiency dropping",
      explanation: `In the last ${half} weeks you covered ${Math.abs(changePercent)}% less ground per heartbeat than in ${span}. This can mean tiredness, heat, illness or hillier routes.`,
      suggestion: "Check you are recovering between runs; an easier week can help.",
    };
  }
  return {
    ...base,
    kind: "ok",
    title: "Efficiency holding steady",
    explanation: `Ground covered per heartbeat in the last ${half} weeks is within ${Math.round(threshold * 100)}% of ${span}.`,
    suggestion: null,
  };
}

function t5(dates: string[]): PeriodFinding | null {
  const { watchFromDays, priority } = PERIOD.T5;
  let best = { days: 0, from: "", to: "" };
  let start = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i > 0 && daysBetween(dates[i - 1], dates[i]) !== 1) start = i;
    const days = i - start + 1;
    // ">=" keeps the most recent of equally long streaks.
    if (days >= best.days) best = { days, from: dates[start], to: dates[i] };
  }
  if (best.days < watchFromDays) return null;
  return {
    code: "T5",
    kind: "watch",
    title: `${best.days} days in a row with a run`,
    explanation: `From ${dayText(best.from)} to ${dayText(best.to)} you ran every day. Rest is when your body adapts to training.`,
    suggestion: "Take a rest day or a very easy day.",
    evidence: { daysInARow: best.days },
    priority,
  };
}

/** Sorted, distinct local dates of the runs. */
function runDates(runs: TrendRun[], timeZone: string): string[] {
  return [...new Set(runs.map((r) => localDate(r.startedAt, timeZone)))].sort();
}

/**
 * Period coaching (rules T1 to T5) for the range starting `from`. T1 to T4 use complete weeks
 * only (Monday to Sunday, before the week holding `today`), from the later of the range start and
 * the first run's week; T5 also looks at the current week, since a streak matters most while it
 * is happening. Fewer than 4 complete weeks gives no findings and says how many more are needed.
 */
export function assessPeriod(
  all: TrendRun[],
  opts: { from: string; today: string; timeZone: string },
): PeriodResult {
  const { timeZone, today } = opts;
  const rangeStart = weekStart(opts.from);
  const runs = all.filter((r) => localDate(r.startedAt, timeZone) >= rangeStart);
  const lastWeek = addDays(weekStart(today), -7);
  const firstRunWeek = runs.length ? weekStart(runDates(runs, timeZone)[0]) : null;
  const firstWeek = firstRunWeek && firstRunWeek > rangeStart ? firstRunWeek : rangeStart;
  const completeWeeks = firstRunWeek ? Math.max(0, daysBetween(firstWeek, lastWeek) / 7 + 1) : 0;
  if (completeWeeks < PERIOD.minWeeks) {
    return {
      completeWeeks,
      needWeeks: PERIOD.minWeeks - completeWeeks,
      findings: [],
      notAssessed: [],
    };
  }

  const complete = runs.filter((r) => localDate(r.startedAt, timeZone) < weekStart(today));
  const buckets = buildBuckets(complete, {
    from: firstWeek,
    to: lastWeek,
    unit: "week",
    timeZone,
    today,
  });
  const findings: PeriodFinding[] = [
    ...t1(complete, runDates(complete, timeZone), completeWeeks, addDays(lastWeek, 6)),
  ];
  const notAssessed: PeriodResult["notAssessed"] = [];
  const add = (area: string, r: PeriodFinding | string | null) => {
    if (typeof r === "string") notAssessed.push({ area, reason: r });
    else if (r) findings.push(r);
  };
  add("weekly distance", t2(buckets.map((b) => b.distanceM)));
  add("easy/hard balance", t3(complete));
  add("efficiency", t4(complete, lastWeek, completeWeeks, timeZone));
  add("rest", t5(runDates(runs, timeZone)));
  findings.sort((a, b) => a.priority - b.priority || a.code.localeCompare(b.code));
  return { completeWeeks, needWeeks: null, findings, notAssessed };
}
