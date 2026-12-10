import type { SupabaseClient } from "@supabase/supabase-js";
import { zonesForProfile } from "@/lib/activities/detail";
import { streamSchema } from "@/lib/activity/types";
import { resolveMaxHr } from "@/lib/profile";
import type { Database, Json } from "@/lib/supabase/database.types";
import { loadBestEfforts, loadHistory, loadRunSummary } from "@/lib/comparison/load";
import { analyseActivity } from "./analyse";
import { RUNNING_SPORTS } from "./config";
import type { AnalysisInput, Verdict } from "./types";

type Admin = SupabaseClient<Database>;

const num = (v: unknown): number => Number(v);
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

/** Reads one run and what the engine needs from the database. Null when the run is not this user's. Throws on a query error. */
export async function loadAnalysisInput(
  admin: Admin,
  userId: string,
  activityId: string,
): Promise<AnalysisInput | null> {
  const activity = await admin
    .from("activities")
    .select("sport, run_type, source, distance_m, moving_s, is_run_walk, has_gps")
    .eq("id", activityId)
    .eq("user_id", userId)
    .maybeSingle();
  if (activity.error) throw new Error(activity.error.message);
  if (!activity.data) return null;

  const [segments, splits, streamRow, profile] = await Promise.all([
    admin
      .from("activity_segments")
      .select("kind, start_offset_s, duration_s, distance_m, avg_hr, avg_cadence_spm")
      .eq("activity_id", activityId)
      .eq("user_id", userId)
      .order("segment_index"),
    admin
      .from("activity_splits")
      .select("distance_m, duration_s, pace_s_per_km, elevation_change_m")
      .eq("activity_id", activityId)
      .eq("user_id", userId)
      .order("split_index"),
    admin
      .from("activity_streams")
      .select("data")
      .eq("activity_id", activityId)
      .eq("user_id", userId)
      .maybeSingle(),
    admin
      .from("profiles")
      .select("max_hr, birth_year, resting_hr, hr_zone_method, hr_zone_bounds")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);
  const failed = [segments.error, splits.error, streamRow.error, profile.error].find(Boolean);
  if (failed) throw new Error(failed.message);

  const a = activity.data;
  const p = profile.data;
  const comparison = await loadComparison(admin, userId, activityId, a.sport);
  const stream = streamSchema.safeParse(streamRow.data?.data);
  return {
    sport: a.sport,
    runType: a.run_type,
    source: a.source,
    distanceM: num(a.distance_m),
    movingS: num(a.moving_s),
    isRunWalk: a.is_run_walk,
    hasGps: a.has_gps,
    segments: (segments.data ?? []).map((s) => ({
      kind: s.kind,
      startOffsetS: num(s.start_offset_s),
      durationS: num(s.duration_s),
      distanceM: num(s.distance_m),
      avgHr: numOrNull(s.avg_hr),
      avgCadenceSpm: numOrNull(s.avg_cadence_spm),
    })),
    splits: (splits.data ?? []).map((s) => ({
      distanceM: num(s.distance_m),
      durationS: num(s.duration_s),
      paceSPerKm: num(s.pace_s_per_km),
      elevationChangeM: numOrNull(s.elevation_change_m),
    })),
    stream: stream.success ? stream.data : null,
    zones: zonesForProfile(p),
    maxHr: p ? resolveMaxHr(p).value : null,
    comparison,
  };
}

/** Earlier runs for the comparison rules, relative to this run's own start. Running sports only. */
async function loadComparison(
  admin: Admin,
  userId: string,
  activityId: string,
  sport: string,
): Promise<AnalysisInput["comparison"]> {
  if (!RUNNING_SPORTS.includes(sport)) return null;
  const self = await loadRunSummary(admin, userId, activityId);
  if (!self) return null;
  const [history, ownBests] = await Promise.all([
    loadHistory(admin, userId, self),
    loadBestEfforts(admin, userId, activityId),
  ]);
  return { self, ownBests, history };
}

export type AnalyseOutcome =
  { ok: true; verdict: Verdict } | { ok: false; reason: "not_found" | "failed" };

/** Analyses a run and saves the result through save_analysis. Never throws. */
export async function analyseAndSave(
  admin: Admin,
  userId: string,
  activityId: string,
): Promise<AnalyseOutcome> {
  try {
    const input = await loadAnalysisInput(admin, userId, activityId);
    if (!input) return { ok: false, reason: "not_found" };
    const result = analyseActivity(input);
    const { data, error } = await admin.rpc("save_analysis", {
      p_user: userId,
      p_activity: activityId,
      p_verdict: result.verdict,
      p_engine_version: result.engineVersion,
      p_not_assessed: result.notAssessed as unknown as Json,
      p_hr_zone_seconds: result.hrZoneSeconds as number[],
      p_findings: result.findings.map((f) => ({
        rule_code: f.code,
        kind: f.kind,
        title: f.title,
        explanation: f.explanation,
        suggestion: f.suggestion,
        evidence: f.evidence ?? {},
        priority: Math.round(f.priority),
      })) as unknown as Json,
    });
    if (error) {
      console.error("analyseAndSave: save_analysis failed:", error.code ?? "", error.message);
      return { ok: false, reason: "failed" };
    }
    if (!data) return { ok: false, reason: "not_found" };
    return { ok: true, verdict: result.verdict };
  } catch (e) {
    console.error("analyseAndSave failed:", e instanceof Error ? e.message : "unknown error");
    return { ok: false, reason: "failed" };
  }
}
