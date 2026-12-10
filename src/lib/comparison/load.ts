import type { SupabaseClient } from "@supabase/supabase-js";
import { COMPARISON, MIN_STRETCH_S, RUNNING_SPORTS } from "@/lib/analysis/config";
import type { Database } from "@/lib/supabase/database.types";
import { bestOf } from "./compare";
import { isSimilar } from "./match";
import type { BestLabel, RunSummary } from "./types";

type Db = SupabaseClient<Database>;

/** Seconds per label; metres for "longest". */
export type EarlierBests = Partial<Record<BestLabel, number>>;
export type History = {
  /** Earlier similar runs, most recent first. */
  similar: RunSummary[];
  /** Best effort per label over all earlier running runs. */
  earlierBests: EarlierBests;
  /** Any earlier run of a running sport. */
  hasEarlierRun: boolean;
};

export const BEST_LABELS: BestLabel[] = ["1km", "1mi", "5km", "10km", "longest"];

const SUMMARY_COLUMNS =
  "id, name, started_at, sport, distance_m, moving_s, avg_hr, avg_cadence_spm, start_lat, start_lng, is_run_walk";

type SummaryRow = {
  id: string;
  name: string;
  started_at: string;
  sport: string;
  distance_m: number | string;
  moving_s: number | string;
  avg_hr: number | string | null;
  avg_cadence_spm: number | string | null;
  start_lat: number | string | null;
  start_lng: number | string | null;
  is_run_walk: boolean;
};
export type SegmentRow = {
  activity_id: string;
  kind: string;
  duration_s: number | string;
  distance_m: number | string;
  avg_hr: number | string | null;
};
type EffortRow = {
  distance_label: string;
  value_s: number | string | null;
  value_m: number | string | null;
};

const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

function check<T>(r: { data: T | null; error: { message: string } | null }): T | null {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

function toSummary(r: SummaryRow): RunSummary {
  return {
    id: r.id,
    name: r.name,
    startedAt: r.started_at,
    sport: r.sport,
    distanceM: Number(r.distance_m),
    movingS: Number(r.moving_s),
    avgHr: numOrNull(r.avg_hr),
    avgCadenceSpm: numOrNull(r.avg_cadence_spm),
    startLat: numOrNull(r.start_lat),
    startLng: numOrNull(r.start_lng),
    isRunWalk: r.is_run_walk,
    running: null,
  };
}

/**
 * Running numbers for a run/walk run. Pace and heart rate come from run stretches of 30 s or
 * more (as the Phase 4 rules use); share of time running counts every run segment against run,
 * walk and stand time, matching W1.
 */
export function runningFrom(segments: SegmentRow[]): RunSummary["running"] {
  const runs = segments.filter((s) => s.kind === "run");
  const counted = segments.filter((s) => ["run", "walk", "stand"].includes(s.kind));
  const stretches = runs.filter((s) => Number(s.duration_s) >= MIN_STRETCH_S);
  const time = stretches.reduce((a, s) => a + Number(s.duration_s), 0);
  const dist = stretches.reduce((a, s) => a + Number(s.distance_m), 0);
  const total = counted.reduce((a, s) => a + Number(s.duration_s), 0);
  if (!(time > 0) || !(dist > 0) || !(total > 0)) return null;
  const runTime = runs.reduce((a, s) => a + Number(s.duration_s), 0);
  const withHr = stretches.filter((s) => s.avg_hr != null);
  const hrTime = withHr.reduce((a, s) => a + Number(s.duration_s), 0);
  return {
    paceSPerKm: time / (dist / 1000),
    sharePercent: (runTime / total) * 100,
    avgHr:
      hrTime > 0
        ? withHr.reduce((a, s) => a + Number(s.avg_hr) * Number(s.duration_s), 0) / hrTime
        : null,
  };
}

async function fillRunning(db: Db, userId: string, runs: RunSummary[]): Promise<void> {
  const ids = runs.filter((r) => r.isRunWalk).map((r) => r.id);
  if (ids.length === 0) return;
  const rows =
    check<SegmentRow[]>(
      await db
        .from("activity_segments")
        .select("activity_id, kind, duration_s, distance_m, avg_hr")
        .eq("user_id", userId)
        .in("activity_id", ids)
        .order("segment_index"),
    ) ?? [];
  for (const r of runs) {
    if (r.isRunWalk) r.running = runningFrom(rows.filter((s) => s.activity_id === r.id));
  }
}

function bestsFrom(rows: EffortRow[], pick: "min" | "first"): EarlierBests {
  const out: EarlierBests = {};
  for (const e of rows) {
    const label = e.distance_label as BestLabel;
    const longest = label === "longest";
    const v = numOrNull(longest ? e.value_m : e.value_s);
    if (v == null) continue;
    const cur = out[label];
    const better = cur == null || (longest ? v > cur : v < cur);
    if (pick === "first" ? cur == null : better) out[label] = v;
  }
  return out;
}

/** One run's summary. Null when the run is not this user's. Throws on a query error. */
export async function loadRunSummary(
  db: Db,
  userId: string,
  activityId: string,
): Promise<RunSummary | null> {
  const row = check<SummaryRow>(
    await db
      .from("activities")
      .select(SUMMARY_COLUMNS)
      .eq("id", activityId)
      .eq("user_id", userId)
      .maybeSingle(),
  );
  if (!row) return null;
  const summary = toSummary(row);
  await fillRunning(db, userId, [summary]);
  return summary;
}

/** This run's own best efforts. */
export async function loadBestEfforts(
  db: Db,
  userId: string,
  activityId: string,
): Promise<EarlierBests> {
  const rows = check<EffortRow[]>(
    await db
      .from("best_efforts")
      .select("distance_label, value_s, value_m")
      .eq("activity_id", activityId)
      .eq("user_id", userId),
  );
  return bestsFrom(rows ?? [], "first");
}

/** This user's latest runs of any sport, newest first. */
export async function loadRecentRuns(db: Db, userId: string, limit: number): Promise<RunSummary[]> {
  const rows = check<SummaryRow[]>(
    await db
      .from("activities")
      .select(SUMMARY_COLUMNS)
      .eq("user_id", userId)
      .order("started_at", { ascending: false })
      .limit(limit),
  );
  return (rows ?? []).map(toSummary);
}

export type SplitPace = { km: number; paceSPerKm: number };

/** One run's per-km pace, in order. */
export async function loadSplits(db: Db, userId: string, activityId: string): Promise<SplitPace[]> {
  const rows = check<{ split_index: number; pace_s_per_km: number | string }[]>(
    await db
      .from("activity_splits")
      .select("split_index, pace_s_per_km")
      .eq("activity_id", activityId)
      .eq("user_id", userId)
      .order("split_index"),
  );
  return (rows ?? []).map((r) => ({ km: r.split_index, paceSPerKm: Number(r.pace_s_per_km) }));
}

/** Earlier similar runs, earlier personal bests, and whether any earlier running run exists. */
export async function loadHistory(db: Db, userId: string, target: RunSummary): Promise<History> {
  const lo = target.distanceM * (1 - COMPARISON.similarDistance);
  const hi = target.distanceM * (1 + COMPARISON.similarDistance);
  // One query per label for the single best value, so the 1000-row API cap never hides it.
  const bestQueries = BEST_LABELS.map((label) => {
    const column = label === "longest" ? "value_m" : "value_s";
    return db
      .from("best_efforts")
      .select("distance_label, value_s, value_m, activities!inner(sport, started_at)")
      .eq("user_id", userId)
      .eq("distance_label", label)
      .in("activities.sport", [...RUNNING_SPORTS])
      .lt("activities.started_at", target.startedAt)
      .not(column, "is", null)
      .order(column, { ascending: label !== "longest" })
      .limit(1);
  });
  const [candidates, earlier, ...efforts] = await Promise.all([
    db
      .from("activities")
      .select(SUMMARY_COLUMNS)
      .eq("user_id", userId)
      .eq("sport", target.sport)
      .lt("started_at", target.startedAt)
      .gte("distance_m", lo)
      .lte("distance_m", hi)
      .order("started_at", { ascending: false })
      .limit(500),
    db
      .from("activities")
      .select("id")
      .eq("user_id", userId)
      .in("sport", [...RUNNING_SPORTS])
      .lt("started_at", target.startedAt)
      .limit(1),
    ...bestQueries,
  ]);

  const similar = (check<SummaryRow[]>(candidates) ?? [])
    .map(toSummary)
    .filter((r) => isSimilar(target, r));
  const best = bestOf(similar);
  // The last five runs (last-5 average), the best run, and the last five run/walk runs (W3).
  const needRunning = new Set([
    ...similar.slice(0, COMPARISON.lastN),
    ...similar.filter((r) => r.isRunWalk).slice(0, COMPARISON.lastN),
  ]);
  if (best) needRunning.add(best);
  await fillRunning(db, userId, [...needRunning]);

  const effortRows = efforts.flatMap((e) => check<EffortRow[]>(e as never) ?? []);
  return {
    similar,
    earlierBests: bestsFrom(effortRows, "min"),
    hasEarlierRun: (check<{ id: string }[]>(earlier) ?? []).length > 0,
  };
}
