import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { zonedToUtcIso } from "@/lib/manual-activity";
import { escapeLike, type ActivityFilters } from "./filters";

export const DEFAULT_TIME_ZONE = "Africa/Johannesburg";

export const LIST_COLUMNS =
  "id, name, started_at, utc_offset_min, timezone, run_type, distance_m, moving_s, avg_pace_s_per_km, avg_hr, verdict, route_geojson, source, has_gps";

export type ActivityListRow = Pick<
  Database["public"]["Tables"]["activities"]["Row"],
  | "id"
  | "name"
  | "started_at"
  | "utc_offset_min"
  | "timezone"
  | "run_type"
  | "distance_m"
  | "moving_s"
  | "avg_pace_s_per_km"
  | "avg_hr"
  | "verdict"
  | "route_geojson"
  | "source"
  | "has_gps"
>;

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The owner's time zone from their profile, falling back to the default if it cannot be read. */
export async function getProfileTimezone(supabase: SupabaseClient<Database>): Promise<string> {
  try {
    const { data } = await supabase.from("profiles").select("timezone").maybeSingle();
    return data?.timezone ?? DEFAULT_TIME_ZONE;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/** Newest-first page of activities. Never touches the streams table. */
export async function listActivities(
  supabase: SupabaseClient<Database>,
  f: ActivityFilters,
  timeZone: string = DEFAULT_TIME_ZONE,
): Promise<{ rows: ActivityListRow[]; hasMore: boolean; error: string | null }> {
  let q = supabase
    .from("activities")
    .select(LIST_COLUMNS)
    .order("started_at", { ascending: false })
    .limit(f.limit + 1);

  const term = f.q ? escapeLike(f.q) : "";
  if (term) q = q.or(`name.ilike.%${term}%,notes.ilike.%${term}%`);
  if (f.from) q = q.gte("started_at", zonedToUtcIso(f.from, "00:00", timeZone));
  if (f.to) q = q.lt("started_at", zonedToUtcIso(nextDay(f.to), "00:00", timeZone));
  if (f.runType) q = q.eq("run_type", f.runType);
  if (f.minKm != null) q = q.gte("distance_m", f.minKm * 1000);
  if (f.maxKm != null) q = q.lte("distance_m", f.maxKm * 1000);
  if (f.source === "manual") q = q.eq("source", "manual");
  if (f.source === "file") q = q.in("source", ["fit", "gpx", "tcx"]);

  const { data, error } = await q;
  if (error) return { rows: [], hasMore: false, error: error.message };
  const rows = (data ?? []) as unknown as ActivityListRow[];
  return { rows: rows.slice(0, f.limit), hasMore: rows.length > f.limit, error: null };
}
