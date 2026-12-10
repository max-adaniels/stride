import type { Derived } from "../activity/derive";
import type { NormalisedActivity } from "../activity/types";

const int = (v: number | null): number | null => (v == null ? null : Math.round(v));
const dp = (v: number | null, places: number): number | null =>
  v == null ? null : Math.round(v * 10 ** places) / 10 ** places;

/** Rows for `public.import_activity`: snake_case column names, integers where the column is an integer. */
export function buildImportPayload(a: NormalisedActivity, d: Derived, timezone: string) {
  const activity = {
    source: a.source,
    sport: a.sport,
    name: a.name,
    started_at: a.startedAt,
    timezone,
    elapsed_s: Math.max(1, Math.round(a.elapsedS)),
    moving_s: Math.max(1, Math.round(a.movingS)),
    distance_m: dp(a.distanceM, 1) ?? 0,
    avg_hr: int(a.avgHr),
    max_hr: int(a.maxHr),
    avg_cadence_spm: int(a.avgCadenceSpm),
    ascent_m: dp(a.ascentM, 1),
    descent_m: dp(a.descentM, 1),
    calories: int(a.calories),
    avg_temp_c: dp(a.avgTempC, 1),
    has_gps: a.hasGps,
    start_lat: d.startLat,
    start_lng: d.startLng,
    route_geojson: d.route,
    hr_zone_seconds: d.hrZoneSeconds ? d.hrZoneSeconds.map((v) => Math.round(v)) : null,
    file_sha256: a.fileSha256,
    garmin_device: a.garminDevice,
    garmin_activity_id: a.garminActivityId,
    utc_offset_min: Math.round(a.utcOffsetMin),
    is_run_walk: a.isRunWalk,
  };

  return {
    activity,
    laps: a.laps.map((l) => ({
      start_offset_s: Math.round(l.startOffsetS),
      duration_s: Math.round(l.durationS),
      distance_m: dp(l.distanceM, 1),
      avg_hr: int(l.avgHr),
      max_hr: int(l.maxHr),
      avg_cadence_spm: int(l.avgCadenceSpm),
      ascent_m: dp(l.ascentM, 1),
    })),
    segments: a.segments.map((s) => ({
      kind: s.kind,
      start_offset_s: Math.round(s.startOffsetS),
      duration_s: dp(s.durationS, 1),
      distance_m: dp(s.distanceM, 1),
      avg_speed_mps: dp(s.avgSpeedMps, 3),
      avg_hr: int(s.avgHr),
      max_hr: int(s.maxHr),
      avg_cadence_spm: int(s.avgCadenceSpm),
    })),
    splits: d.splits.map((s) => ({
      split_index: s.index,
      distance_m: dp(s.distanceM, 1),
      duration_s: dp(s.durationS, 1),
      pace_s_per_km: dp(s.paceSPerKm, 2),
      avg_hr: s.avgHr,
      avg_cadence_spm: s.avgCadenceSpm,
      elevation_change_m: dp(s.elevationChangeM, 1),
    })),
    stream: a.stream,
    best: d.bestEfforts.map((b) => ({
      label: b.label,
      value_s: dp(b.valueS, 1),
      value_m: dp(b.valueM, 1),
    })),
  };
}
