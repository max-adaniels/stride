-- One transaction per imported activity: the activity row plus laps, segments, splits, stream and
-- best efforts. Returns the new id, or null when a duplicate-detection index rejects the row
-- (same file hash, same Garmin activity id, or same start and moving time). Called by the import
-- route with the service role; the route sets p_user from the signed-in session, never from input.
create or replace function public.import_activity(
  p_user uuid,
  p_activity jsonb,
  p_laps jsonb,
  p_segments jsonb,
  p_splits jsonb,
  p_stream jsonb,
  p_best jsonb,
  p_job uuid
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.activities;
  v_id uuid;
begin
  r := jsonb_populate_record(null::public.activities, p_activity);

  begin
    insert into public.activities (
      user_id, source, sport, name, started_at, timezone, elapsed_s, moving_s, distance_m,
      avg_hr, max_hr, avg_cadence_spm, ascent_m, descent_m, calories, avg_temp_c, has_gps,
      start_lat, start_lng, route_geojson, hr_zone_seconds, file_sha256, garmin_device,
      garmin_activity_id, utc_offset_min, is_run_walk, import_job_id
    ) values (
      p_user, r.source, r.sport, r.name, r.started_at, r.timezone, r.elapsed_s, r.moving_s, r.distance_m,
      r.avg_hr, r.max_hr, r.avg_cadence_spm, r.ascent_m, r.descent_m, r.calories, r.avg_temp_c, r.has_gps,
      r.start_lat, r.start_lng, r.route_geojson, r.hr_zone_seconds, r.file_sha256, r.garmin_device,
      r.garmin_activity_id, r.utc_offset_min, r.is_run_walk, p_job
    ) returning id into v_id;
  exception when unique_violation then
    return null;
  end;

  insert into public.activity_laps
    (activity_id, user_id, lap_index, start_offset_s, duration_s, distance_m, avg_hr, max_hr, avg_cadence_spm, ascent_m)
  select v_id, p_user, (e.ord - 1)::smallint,
    round((e.val->>'start_offset_s')::numeric)::int, round((e.val->>'duration_s')::numeric)::int,
    (e.val->>'distance_m')::numeric, round((e.val->>'avg_hr')::numeric)::smallint,
    round((e.val->>'max_hr')::numeric)::smallint, round((e.val->>'avg_cadence_spm')::numeric)::smallint,
    (e.val->>'ascent_m')::numeric
  from jsonb_array_elements(coalesce(p_laps, '[]'::jsonb)) with ordinality as e(val, ord);

  insert into public.activity_segments
    (activity_id, user_id, segment_index, kind, start_offset_s, duration_s, distance_m, avg_speed_mps, avg_hr, max_hr, avg_cadence_spm)
  select v_id, p_user, (e.ord - 1)::smallint, (e.val->>'kind')::public.segment_kind,
    round((e.val->>'start_offset_s')::numeric)::int, (e.val->>'duration_s')::numeric,
    (e.val->>'distance_m')::numeric, (e.val->>'avg_speed_mps')::numeric,
    round((e.val->>'avg_hr')::numeric)::smallint, round((e.val->>'max_hr')::numeric)::smallint,
    round((e.val->>'avg_cadence_spm')::numeric)::smallint
  from jsonb_array_elements(coalesce(p_segments, '[]'::jsonb)) with ordinality as e(val, ord);

  insert into public.activity_splits
    (activity_id, user_id, split_index, distance_m, duration_s, pace_s_per_km, avg_hr, avg_cadence_spm, elevation_change_m)
  select v_id, p_user, (e.val->>'split_index')::smallint, (e.val->>'distance_m')::numeric,
    (e.val->>'duration_s')::numeric, (e.val->>'pace_s_per_km')::numeric,
    round((e.val->>'avg_hr')::numeric)::smallint, round((e.val->>'avg_cadence_spm')::numeric)::smallint,
    (e.val->>'elevation_change_m')::numeric
  from jsonb_array_elements(coalesce(p_splits, '[]'::jsonb)) as e(val);

  if p_stream is not null and jsonb_typeof(p_stream) = 'object' then
    insert into public.activity_streams (activity_id, user_id, sample_count, data)
    values (v_id, p_user, jsonb_array_length(p_stream->'t'), p_stream);
  end if;

  insert into public.best_efforts (user_id, activity_id, distance_label, value_s, value_m, achieved_at)
  select p_user, v_id, e.val->>'label', (e.val->>'value_s')::numeric, (e.val->>'value_m')::numeric, r.started_at
  from jsonb_array_elements(coalesce(p_best, '[]'::jsonb)) as e(val);

  return v_id;
end;
$$;

revoke all on function public.import_activity(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.import_activity(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, uuid)
  to service_role;
