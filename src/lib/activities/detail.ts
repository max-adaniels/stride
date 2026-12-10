import type { SupabaseClient } from "@supabase/supabase-js";
import { streamSchema, type Stream } from "@/lib/activity/types";
import { RUNNING_SPORTS } from "@/lib/analysis/config";
import { loadBestEfforts, loadHistory, loadRunSummary } from "@/lib/comparison/load";
import { buildComparisonView, type ComparisonView } from "@/lib/comparison/view";
import { computeZones, type Zone, type ZoneMethod } from "@/lib/hr-zones";
import { resolveMaxHr } from "@/lib/profile";
import type { Database } from "@/lib/supabase/database.types";

type Tables = Database["public"]["Tables"];

export type ActivityRow = Tables["activities"]["Row"];
export type SplitRow = Pick<
  Tables["activity_splits"]["Row"],
  | "split_index"
  | "distance_m"
  | "duration_s"
  | "pace_s_per_km"
  | "avg_hr"
  | "avg_cadence_spm"
  | "elevation_change_m"
>;
export type LapRow = Pick<
  Tables["activity_laps"]["Row"],
  | "lap_index"
  | "start_offset_s"
  | "duration_s"
  | "distance_m"
  | "avg_hr"
  | "max_hr"
  | "avg_cadence_spm"
  | "ascent_m"
>;
export type SegmentRow = Pick<
  Tables["activity_segments"]["Row"],
  | "segment_index"
  | "kind"
  | "start_offset_s"
  | "duration_s"
  | "distance_m"
  | "avg_speed_mps"
  | "avg_hr"
  | "max_hr"
  | "avg_cadence_spm"
>;
export type FindingRow = Pick<
  Tables["findings"]["Row"],
  "rule_code" | "kind" | "title" | "explanation" | "evidence" | "suggestion" | "priority"
>;
export type ProfileForZones = Pick<
  Tables["profiles"]["Row"],
  "max_hr" | "birth_year" | "resting_hr" | "hr_zone_method" | "hr_zone_bounds"
>;

export type ActivityDetail = {
  activity: ActivityRow;
  comparison: ComparisonView | null;
  findings: FindingRow[];
  laps: LapRow[];
  segments: SegmentRow[];
  splits: SplitRow[];
  stream: Stream | null;
  profile: Tables["profiles"]["Row"] | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(id: string): boolean {
  return UUID.test(id);
}

/**
 * The comparison panel's data, read under RLS with the run's own owner id. Running sports with a
 * distance only.
 */
async function loadComparisonView(
  supabase: SupabaseClient<Database>,
  activity: ActivityRow,
): Promise<ComparisonView | null> {
  if (!RUNNING_SPORTS.includes(activity.sport) || !(Number(activity.distance_m) > 0)) return null;
  const self = await loadRunSummary(supabase, activity.user_id, activity.id);
  if (!self) return null;
  const [history, ownBests] = await Promise.all([
    loadHistory(supabase, activity.user_id, self),
    loadBestEfforts(supabase, activity.user_id, activity.id),
  ]);
  return buildComparisonView(self, history, ownBests);
}

/** One run with its splits, laps, segments and (detail page only) its time series. Null when not found. */
export async function getActivityDetail(
  supabase: SupabaseClient<Database>,
  id: string,
): Promise<ActivityDetail | null> {
  if (!isUuid(id)) return null;

  const { data: activity, error: activityError } = await supabase
    .from("activities")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (activityError) throw new Error(activityError.message);
  if (!activity) return null;

  const [laps, segments, splits, streamRow, profile, findings] = await Promise.all([
    supabase.from("activity_laps").select("*").eq("activity_id", id).order("lap_index"),
    supabase.from("activity_segments").select("*").eq("activity_id", id).order("segment_index"),
    supabase.from("activity_splits").select("*").eq("activity_id", id).order("split_index"),
    supabase.from("activity_streams").select("data").eq("activity_id", id).maybeSingle(),
    supabase.from("profiles").select("*").maybeSingle(),
    supabase
      .from("findings")
      .select("rule_code, kind, title, explanation, evidence, suggestion, priority")
      .eq("activity_id", id)
      .order("priority", { ascending: true })
      .order("rule_code", { ascending: true }),
  ]);

  const failed = [
    laps.error,
    segments.error,
    splits.error,
    streamRow.error,
    profile.error,
    findings.error,
  ].find(Boolean);
  if (failed) throw new Error(failed.message);

  const parsed = streamSchema.safeParse(streamRow.data?.data);
  const comparison = await loadComparisonView(supabase, activity);

  return {
    activity,
    comparison,
    findings: (findings.data ?? []) as FindingRow[],
    laps: (laps.data ?? []) as LapRow[],
    segments: (segments.data ?? []) as SegmentRow[],
    splits: (splits.data ?? []) as SplitRow[],
    stream: parsed.success ? parsed.data : null,
    profile: profile.data ?? null,
  };
}

/** Heart-rate zones from the owner's profile; null when no maximum heart rate can be worked out. */
export function zonesForProfile(profile: ProfileForZones | null): Zone[] | null {
  if (!profile) return null;
  const maxHr = resolveMaxHr(profile).value;
  if (maxHr == null) return null;
  const method = (profile.hr_zone_method === "reserve" ? "reserve" : "watch") as ZoneMethod;
  const input = {
    maxHr,
    restingHr: profile.resting_hr,
    watchBounds: profile.hr_zone_bounds,
  };
  return computeZones({ ...input, method }) ?? computeZones({ ...input, method: "watch" });
}
