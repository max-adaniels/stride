import type { SupabaseClient } from "@supabase/supabase-js";
import { RUNNING_SPORTS } from "@/lib/analysis/config";
import type { FindingKind, Verdict } from "@/lib/analysis/types";
import { BEST_LABELS, runningFrom, type SegmentRow } from "@/lib/comparison/load";
import type { BestLabel } from "@/lib/comparison/types";
import type { Database } from "@/lib/supabase/database.types";
import type { TrendRun } from "./types";
import { localDate } from "./weeks";

type Db = SupabaseClient<Database>;

/** Supabase returns at most this many rows per request. */
const PAGE = 1000;
/** Run ids per segments request, so the request URL stays short. */
const ID_CHUNK = 20;

export type Page<T> = { data: T[] | null; error: { message: string } | null };

function check<T>(r: { data: T | null; error: { message: string } | null }): T | null {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** Every row of a query, one page of 1,000 at a time. */
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<Page<T>>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = check(await page(from, from + PAGE - 1)) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

const num = (v: unknown): number | null => (v == null ? null : Number(v));

type RunRow = {
  id: string;
  name: string;
  started_at: string;
  distance_m: number | string;
  moving_s: number | string;
  avg_hr: number | string | null;
  hr_zone_seconds: number[] | null;
  is_run_walk: boolean;
};

/**
 * This user's running activities from `fromIso` (all when null), oldest first, with running
 * numbers for run/walk runs. Reads every page, so more than 1,000 runs all come back.
 */
export async function loadTrendRuns(
  db: Db,
  userId: string,
  fromIso: string | null,
): Promise<TrendRun[]> {
  const rows = await allRows<RunRow>((from, to) => {
    let q = db
      .from("activities")
      .select("id, name, started_at, distance_m, moving_s, avg_hr, hr_zone_seconds, is_run_walk")
      .eq("user_id", userId)
      .in("sport", [...RUNNING_SPORTS]);
    if (fromIso) q = q.gte("started_at", fromIso);
    return q
      .order("started_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to) as never;
  });
  const runs: TrendRun[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    startedAt: r.started_at,
    distanceM: Number(r.distance_m),
    movingS: Number(r.moving_s),
    avgHr: num(r.avg_hr),
    zoneSeconds: r.hr_zone_seconds,
    isRunWalk: r.is_run_walk,
    running: null,
  }));

  const runWalk = runs.filter((r) => r.isRunWalk);
  for (let i = 0; i < runWalk.length; i += ID_CHUNK) {
    const chunk = runWalk.slice(i, i + ID_CHUNK);
    const segments = await allRows<SegmentRow>(
      (from, to) =>
        db
          .from("activity_segments")
          .select("activity_id, kind, duration_s, distance_m, avg_hr")
          .eq("user_id", userId)
          .in(
            "activity_id",
            chunk.map((r) => r.id),
          )
          .order("activity_id")
          .order("segment_index")
          .range(from, to) as never,
    );
    for (const r of chunk) {
      const running = runningFrom(segments.filter((s) => s.activity_id === r.id));
      r.running = running ? { paceSPerKm: running.paceSPerKm, avgHr: running.avgHr } : null;
    }
  }
  return runs;
}

/**
 * The local date of every running activity of all time, oldest first, one per run. Reads only
 * start times, every page, for the weekly streak.
 */
export async function loadRunDates(db: Db, userId: string, timeZone: string): Promise<string[]> {
  const rows = await allRows<{ started_at: string }>(
    (from, to) =>
      db
        .from("activities")
        .select("started_at")
        .eq("user_id", userId)
        .in("sport", [...RUNNING_SPORTS])
        .order("started_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to) as never,
  );
  return rows.map((r) => localDate(r.started_at, timeZone));
}

export type LastRun = {
  id: string;
  name: string;
  startedAt: string;
  distanceM: number;
  movingS: number;
  paceSPerKm: number | null;
  verdict: Verdict | null;
  route: unknown;
  topFinding: { kind: FindingKind; title: string } | null;
};

type LastRunRow = {
  id: string;
  name: string;
  started_at: string;
  distance_m: number | string;
  moving_s: number | string;
  avg_pace_s_per_km: number | string | null;
  verdict: Verdict | null;
  route_geojson: unknown;
};

const KIND_RANK: Record<FindingKind, number> = {
  problem: 0,
  watch: 0,
  strength: 1,
  ok: 2,
  info: 3,
};

/** The latest running activity and its most important finding; null with none. */
export async function loadLastRun(db: Db, userId: string): Promise<LastRun | null> {
  const row = check<LastRunRow>(
    await db
      .from("activities")
      .select(
        "id, name, started_at, distance_m, moving_s, avg_pace_s_per_km, verdict, route_geojson",
      )
      .eq("user_id", userId)
      .in("sport", [...RUNNING_SPORTS])
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  );
  if (!row) return null;
  const findings =
    check(
      await db
        .from("findings")
        .select("rule_code, kind, title, priority")
        .eq("user_id", userId)
        .eq("activity_id", row.id),
    ) ?? [];
  const top =
    findings
      .filter((f) => f.kind !== "info")
      .sort(
        (a, b) =>
          KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
          a.priority - b.priority ||
          a.rule_code.localeCompare(b.rule_code),
      )[0] ?? null;
  return {
    id: row.id,
    name: row.name,
    startedAt: row.started_at,
    distanceM: Number(row.distance_m),
    movingS: Number(row.moving_s),
    paceSPerKm: num(row.avg_pace_s_per_km),
    verdict: row.verdict,
    route: row.route_geojson,
    topFinding: top ? { kind: top.kind, title: top.title } : null,
  };
}

export type CurrentBest = {
  label: BestLabel;
  /** Seconds; metres for "longest". */
  value: number;
  activityId: string;
  achievedAt: string;
};

/** The best effort so far at each distance, one ordered query per distance. */
export async function loadCurrentBests(db: Db, userId: string): Promise<CurrentBest[]> {
  const results = await Promise.all(
    BEST_LABELS.map((label) => {
      const column = label === "longest" ? "value_m" : "value_s";
      return db
        .from("best_efforts")
        .select("distance_label, value_s, value_m, achieved_at, activity_id")
        .eq("user_id", userId)
        .eq("distance_label", label)
        .not(column, "is", null)
        .order(column, { ascending: label !== "longest" })
        .limit(1);
    }),
  );
  const out: CurrentBest[] = [];
  results.forEach((r, i) => {
    const row = (check(r) ?? [])[0];
    if (!row) return;
    const label = BEST_LABELS[i];
    const value = num(label === "longest" ? row.value_m : row.value_s);
    if (value == null) return;
    out.push({ label, value, activityId: row.activity_id, achievedAt: row.achieved_at });
  });
  return out;
}
