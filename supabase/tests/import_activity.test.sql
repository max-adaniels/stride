-- import_activity(): writes an activity and its child rows in one transaction, returns null for
-- duplicates (same file, same Garmin id, same start and duration), and is callable by service_role only.
-- Runs under `supabase test db` (pgTAP). The same DO block is run against stride-prod inside a
-- rolled-back transaction.
begin;
select plan(1);

do $imp$
declare
  u uuid := '00000000-0000-0000-0000-0000000000c3';
  job uuid;
  id1 uuid;
  id2 uuid;
  id3 uuid;
  id4 uuid;
  n bigint;
  act jsonb;
  laps jsonb := '[{"start_offset_s":0,"duration_s":900,"distance_m":2500,"avg_hr":150,"max_hr":170,"avg_cadence_spm":160,"ascent_m":3},
                  {"start_offset_s":900,"duration_s":800,"distance_m":2500,"avg_hr":null,"max_hr":null,"avg_cadence_spm":null,"ascent_m":null}]';
  segs jsonb := '[{"kind":"run","start_offset_s":0,"duration_s":600.5,"distance_m":1800.2,"avg_speed_mps":3.0,"avg_hr":160,"max_hr":170,"avg_cadence_spm":170},
                  {"kind":"walk","start_offset_s":600,"duration_s":120,"distance_m":150,"avg_speed_mps":1.25,"avg_hr":null,"max_hr":null,"avg_cadence_spm":null},
                  {"kind":"stand","start_offset_s":720,"duration_s":10,"distance_m":0,"avg_speed_mps":null,"avg_hr":null,"max_hr":null,"avg_cadence_spm":null}]';
  splits jsonb := '[{"split_index":1,"distance_m":1000,"duration_s":340,"pace_s_per_km":340,"avg_hr":155,"avg_cadence_spm":160,"elevation_change_m":2.5},
                    {"split_index":2,"distance_m":1000,"duration_s":340,"pace_s_per_km":340,"avg_hr":null,"avg_cadence_spm":null,"elevation_change_m":null},
                    {"split_index":3,"distance_m":1000,"duration_s":340,"pace_s_per_km":340,"avg_hr":null,"avg_cadence_spm":null,"elevation_change_m":null},
                    {"split_index":4,"distance_m":1000,"duration_s":340,"pace_s_per_km":340,"avg_hr":null,"avg_cadence_spm":null,"elevation_change_m":null},
                    {"split_index":5,"distance_m":1000,"duration_s":340,"pace_s_per_km":340,"avg_hr":null,"avg_cadence_spm":null,"elevation_change_m":null}]';
  stream jsonb := '{"t":[0,5,10],"lat":[null,null,null],"lng":[null,null,null],"dist":[0,15,30],"alt":[null,null,null],"hr":[150,151,152],"cad":[160,160,160],"spd":[3,3,3]}';
  best jsonb := '[{"label":"1km","value_s":300.5,"value_m":null},{"label":"longest","value_s":null,"value_m":5000}]';
begin
  insert into auth.users (id, email) values (u, 'c@test.local');
  insert into public.import_jobs (user_id, method) values (u, 'files') returning id into job;

  act := jsonb_build_object(
    'source','fit','sport','running','name','Morning run','started_at','2026-11-07T04:30:00Z',
    'timezone','Africa/Johannesburg','elapsed_s',1800,'moving_s',1700,'distance_m',5000.4,
    'avg_hr',155,'max_hr',178,'avg_cadence_spm',160,'ascent_m',12.5,'descent_m',10,'calories',380,
    'avg_temp_c',24,'has_gps',false,'hr_zone_seconds',jsonb_build_array(0,60,900,700,40),
    'file_sha256',repeat('a',64),'garmin_device','fr55','garmin_activity_id',12345678901,
    'utc_offset_min',120,'is_run_walk',true);

  -- First import succeeds and writes every child row, linked to the job.
  id1 := public.import_activity(u, act, laps, segs, splits, stream, best, job);
  if id1 is null then raise exception 'first import returned null'; end if;
  select count(*) into n from public.activities where user_id = u and import_job_id = job and avg_pace_s_per_km is not null;
  if n <> 1 then raise exception 'expected 1 linked activity with pace, got %', n; end if;
  select count(*) into n from public.activity_laps where activity_id = id1 and user_id = u;
  if n <> 2 then raise exception 'expected 2 laps, got %', n; end if;
  select count(*) into n from public.activity_segments where activity_id = id1 and user_id = u;
  if n <> 3 then raise exception 'expected 3 segments, got %', n; end if;
  select count(*) into n from public.activity_splits where activity_id = id1 and user_id = u;
  if n <> 5 then raise exception 'expected 5 splits, got %', n; end if;
  select count(*) into n from public.activity_streams where activity_id = id1 and sample_count = 3;
  if n <> 1 then raise exception 'expected 1 stream of 3 samples, got %', n; end if;
  select count(*) into n from public.best_efforts where activity_id = id1 and user_id = u;
  if n <> 2 then raise exception 'expected 2 best efforts, got %', n; end if;

  -- Same file hash: duplicate.
  id2 := public.import_activity(u, act || '{"garmin_activity_id":1,"started_at":"2026-11-08T04:30:00Z"}', laps, segs, splits, stream, best, job);
  if id2 is not null then raise exception 'same sha was imported twice'; end if;
  -- Same Garmin id, different bytes: duplicate.
  id3 := public.import_activity(u, act || ('{"file_sha256":"' || repeat('b',64) || '","started_at":"2026-11-08T04:30:00Z"}')::jsonb, laps, segs, splits, stream, best, job);
  if id3 is not null then raise exception 'same Garmin id was imported twice'; end if;
  -- Same start and duration, different bytes and id: duplicate.
  id4 := public.import_activity(u, act || ('{"file_sha256":"' || repeat('c',64) || '","garmin_activity_id":2}')::jsonb, laps, segs, splits, stream, best, job);
  if id4 is not null then raise exception 'same start and duration was imported twice'; end if;

  -- Rejected duplicates leave nothing behind.
  select count(*) into n from public.activities where user_id = u;
  if n <> 1 then raise exception 'expected 1 activity, got %', n; end if;
  select count(*) into n from public.activity_laps where user_id = u;
  if n <> 2 then raise exception 'duplicate left laps behind (%)', n; end if;

  -- anon and authenticated cannot call it.
  set local role authenticated;
  begin
    perform public.import_activity(u, act, laps, segs, splits, stream, best, job);
    raise exception 'authenticated could execute import_activity';
  exception when insufficient_privilege then null;
  end;
  reset role;
  set local role anon;
  begin
    perform public.import_activity(u, act, laps, segs, splits, stream, best, job);
    raise exception 'anon could execute import_activity';
  exception when insufficient_privilege then null;
  end;
  reset role;
end
$imp$;

select ok(true, 'import_activity writes once, rejects duplicates, and is service_role only');
select * from finish();
rollback;
