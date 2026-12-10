import type { Bucket, BucketUnit, TrendRun } from "./types";

const DAY_MS = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function localDate(iso: string, timeZone: string): string {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(timeZone, f);
  }
  return f.format(new Date(iso));
}

const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, n: number): string {
  return fromMs(toMs(date) + n * DAY_MS);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: string, b: string): number {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

/** The Monday on or before a date. */
export function weekStart(date: string): string {
  const day = new Date(toMs(date)).getUTCDay(); // 0 Sunday .. 6 Saturday
  return addDays(date, -((day + 6) % 7));
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function nextMonth(start: string): string {
  const d = new Date(toMs(start));
  d.setUTCMonth(d.getUTCMonth() + 1);
  return fromMs(d.getTime());
}

/**
 * Metres per heartbeat: speed in metres per minute over heart rate. Run/walk runs use their
 * running stretches, as the Phase 5 comparison does. Null without distance or heart rate.
 */
export function runEfficiency(run: TrendRun): number | null {
  if (run.isRunWalk && run.running) {
    const { paceSPerKm, avgHr } = run.running;
    if (avgHr == null || !(avgHr > 0) || !(paceSPerKm > 0)) return null;
    return 60_000 / paceSPerKm / avgHr;
  }
  if (run.avgHr == null || !(run.avgHr > 0) || !(run.distanceM > 0) || !(run.movingS > 0)) {
    return null;
  }
  return run.distanceM / (run.movingS / 60) / run.avgHr;
}

function emptyBucket(start: string, partial: boolean): Bucket {
  return {
    start,
    runs: 0,
    distanceM: 0,
    movingS: 0,
    paceSPerKm: null,
    avgHr: null,
    zoneSeconds: [0, 0, 0, 0, 0],
    efficiency: null,
    partial,
  };
}

/** Fills a bucket's totals from its runs. */
function fill(bucket: Bucket, runs: TrendRun[]): Bucket {
  bucket.runs = runs.length;
  bucket.distanceM = runs.reduce((a, r) => a + r.distanceM, 0);
  bucket.movingS = runs.reduce((a, r) => a + r.movingS, 0);
  bucket.paceSPerKm = bucket.distanceM > 0 ? bucket.movingS / (bucket.distanceM / 1000) : null;
  const withHr = runs.filter((r) => r.avgHr != null);
  const hrTime = withHr.reduce((a, r) => a + r.movingS, 0);
  bucket.avgHr =
    hrTime > 0 ? withHr.reduce((a, r) => a + (r.avgHr as number) * r.movingS, 0) / hrTime : null;
  for (const r of runs) {
    r.zoneSeconds?.forEach((s, i) => {
      if (i < 5) bucket.zoneSeconds[i] += s;
    });
  }
  const eff = runs.map(runEfficiency).filter((e): e is number => e != null);
  bucket.efficiency = eff.length > 0 ? eff.reduce((a, e) => a + e, 0) / eff.length : null;
  return bucket;
}

/**
 * One bucket per week (Monday start) or month from the bucket holding `from` to the one holding
 * `to`, empty ones included. Runs are placed by their local date; runs outside are left out.
 */
export function buildBuckets(
  runs: TrendRun[],
  opts: { from: string; to: string; unit: BucketUnit; timeZone: string; today: string },
): Bucket[] {
  const startOf = opts.unit === "week" ? weekStart : monthStart;
  const next = opts.unit === "week" ? (d: string) => addDays(d, 7) : nextMonth;
  const current = startOf(opts.today);
  const byStart = new Map<string, TrendRun[]>();
  for (const r of runs) {
    const key = startOf(localDate(r.startedAt, opts.timeZone));
    const list = byStart.get(key);
    if (list) list.push(r);
    else byStart.set(key, [r]);
  }
  const out: Bucket[] = [];
  const last = startOf(opts.to);
  for (let s = startOf(opts.from); s <= last; s = next(s)) {
    out.push(fill(emptyBucket(s, s === current), byStart.get(s) ?? []));
  }
  return out;
}
