-- Extensions
create extension if not exists "pgcrypto";

-- Enums
create type activity_source as enum ('fit', 'gpx', 'tcx', 'manual');
create type run_type as enum ('easy', 'long', 'recovery', 'tempo', 'intervals', 'race', 'other');
create type finding_kind as enum ('strength', 'ok', 'watch', 'problem');
create type verdict as enum ('strong', 'solid', 'needs_attention', 'not_enough_data');
create type import_status as enum ('running', 'done', 'cancelled', 'failed');
create type segment_kind as enum ('run', 'walk', 'stand', 'other');

-- Shared trigger
create or replace function set_updated_at() returns trigger as $$
begin new.updated_at = now(); return new; end;
$$ language plpgsql;

-- Profile (one row per owner)
create table profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  birth_year smallint check (birth_year between 1920 and 2020),
  max_hr smallint check (max_hr between 120 and 230),
  resting_hr smallint check (resting_hr between 30 and 100),
  units text not null default 'metric' check (units in ('metric','imperial')),
  timezone text not null default 'Africa/Johannesburg',
  height_cm numeric(4,1) check (height_cm between 100 and 250),
  sex text check (sex in ('female','male','other')),   -- optional, used only for estimates
  hr_zone_method text not null default 'watch' check (hr_zone_method in ('watch','reserve')),
  hr_zone_bounds smallint[],                    -- 6 upper bpm bounds from the watch, e.g. {104,124,145,166,186,207}
  hr_source text not null default 'estimated' check (hr_source in ('estimated','watch','observed','manual')),
  ai_summary_enabled boolean not null default false,
  theme text not null default 'system' check (theme in ('system','light','dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on profiles
  for each row execute function set_updated_at();

-- Privacy zones
create table privacy_zones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  radius_m integer not null check (radius_m between 100 and 1000),
  created_at timestamptz not null default now()
);
create index privacy_zones_user_idx on privacy_zones(user_id);

-- Activities
create table activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source activity_source not null,
  sport text not null default 'running',       -- running, trail_running, treadmill, walking, strength, other
  name text not null,
  run_type run_type,
  started_at timestamptz not null,
  timezone text not null default 'Africa/Johannesburg',
  elapsed_s integer not null check (elapsed_s > 0),
  moving_s integer not null check (moving_s > 0),
  distance_m numeric(10,1) not null check (distance_m >= 0),
  avg_pace_s_per_km numeric(7,2) generated always as
    (case when distance_m > 0 then moving_s / (distance_m / 1000.0) end) stored,
  avg_hr smallint,
  max_hr smallint,
  avg_cadence_spm smallint,
  ascent_m numeric(7,1),
  descent_m numeric(7,1),
  calories integer,
  avg_temp_c numeric(4,1),
  perceived_effort smallint check (perceived_effort between 1 and 10),
  notes text,
  has_gps boolean not null default false,
  start_lat double precision,
  start_lng double precision,
  route_geojson jsonb,                          -- simplified LineString (about 200 points) for thumbnails
  hr_zone_seconds integer[],                    -- 5 values, time in Z1..Z5 at analysis time
  file_sha256 text,                             -- for duplicate detection
  garmin_device text,
  garmin_activity_id bigint,                    -- from file name <id>_ACTIVITY.fit
  utc_offset_min smallint,                      -- local time offset from the file's local timestamp
  is_run_walk boolean not null default false,
  import_job_id uuid,
  verdict verdict,
  engine_version text,
  analysed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger activities_updated before update on activities
  for each row execute function set_updated_at();
create unique index activities_user_sha_uidx on activities(user_id, file_sha256) where file_sha256 is not null;
create unique index activities_user_start_uidx on activities(user_id, started_at, moving_s);
create unique index activities_user_garmin_uidx on activities(user_id, garmin_activity_id) where garmin_activity_id is not null;
create index activities_user_started_idx on activities(user_id, started_at desc);
create index activities_user_type_idx on activities(user_id, run_type);
create index activities_user_distance_idx on activities(user_id, distance_m);

-- Laps recorded by the watch
create table activity_laps (
  activity_id uuid not null references activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lap_index smallint not null,
  start_offset_s integer not null,
  duration_s integer not null,
  distance_m numeric(9,1) not null,
  avg_hr smallint,
  max_hr smallint,
  avg_cadence_spm smallint,
  ascent_m numeric(7,1),
  primary key (activity_id, lap_index)
);

-- Run / walk / stand segments (watch detection or inferred)
create table activity_segments (
  activity_id uuid not null references activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  segment_index smallint not null,
  kind segment_kind not null,
  start_offset_s integer not null,
  duration_s numeric(8,1) not null,
  distance_m numeric(8,1) not null,
  avg_speed_mps numeric(5,3),
  avg_hr smallint,
  max_hr smallint,
  avg_cadence_spm smallint,
  primary key (activity_id, segment_index)
);

-- Computed per-kilometre splits
create table activity_splits (
  activity_id uuid not null references activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  split_index smallint not null,                -- 1-based; last split may be partial
  distance_m numeric(8,1) not null,
  duration_s numeric(8,1) not null,
  pace_s_per_km numeric(7,2) not null,
  avg_hr smallint,
  avg_cadence_spm smallint,
  elevation_change_m numeric(6,1),
  primary key (activity_id, split_index)
);

-- Time series at the watch's recording interval (1 to 14 s), one row per activity
create table activity_streams (
  activity_id uuid primary key references activities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  sample_count integer not null,
  data jsonb not null    -- {"t":[], "lat":[], "lng":[], "dist":[], "alt":[], "hr":[], "cad":[], "spd":[]} parallel arrays
);

-- Fastest efforts
create table best_efforts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid not null references activities(id) on delete cascade,
  distance_label text not null check (distance_label in ('1km','1mi','5km','10km','longest')),
  value_s numeric(9,1),            -- elapsed seconds for timed distances
  value_m numeric(10,1),           -- distance for 'longest'
  achieved_at timestamptz not null
);
create index best_efforts_user_label_idx on best_efforts(user_id, distance_label, value_s);

-- Coaching findings (per activity or per period)
create table findings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid references activities(id) on delete cascade,
  period_start date,
  period_end date,
  rule_code text not null,          -- P1, H2, T3 ...
  kind finding_kind not null,
  title text not null,
  explanation text not null,
  suggestion text,
  evidence jsonb not null default '{}',
  priority smallint not null default 50,  -- lower shows first
  engine_version text not null,
  created_at timestamptz not null default now(),
  check ((activity_id is not null) <> (period_start is not null))
);
create index findings_activity_idx on findings(activity_id);
create index findings_user_period_idx on findings(user_id, period_start, period_end);

-- Saved AI summaries
create table ai_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id uuid references activities(id) on delete cascade,
  period_start date,
  period_end date,
  model text not null,
  input_hash text not null,
  body text not null,
  created_at timestamptz not null default now(),
  check ((activity_id is not null) <> (period_start is not null))
);
create unique index ai_summaries_activity_uidx on ai_summaries(activity_id, input_hash) where activity_id is not null;
create index ai_summaries_user_idx on ai_summaries(user_id, created_at desc);

-- Import jobs
create table import_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  method text not null check (method in ('watch_folder','zip','files')),
  status import_status not null default 'running',
  total_files integer not null default 0,
  imported integer not null default 0,
  duplicates integer not null default 0,
  failed integer not null default 0,
  results jsonb not null default '[]',   -- [{file, status, activity_id?, reason?}]
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table activities add constraint activities_import_job_fk
  foreign key (import_job_id) references import_jobs(id) on delete set null;

-- Body measurements (F19); one entry per date
create table body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measured_on date not null,
  weight_kg numeric(5,1) not null check (weight_kg between 30 and 300),
  body_fat_pct numeric(4,1) check (body_fat_pct between 3 and 60),
  resting_hr smallint check (resting_hr between 30 and 100),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, measured_on)
);
create trigger body_measurements_updated before update on body_measurements
  for each row execute function set_updated_at();
create index body_measurements_user_date_idx on body_measurements(user_id, measured_on desc);

-- Weekly view used by Dashboard and Trends
create view weekly_stats with (security_invoker = true) as
select
  user_id,
  date_trunc('week', started_at at time zone 'Africa/Johannesburg')::date as week_start,
  count(*) as runs,
  sum(distance_m) / 1000.0 as distance_km,
  sum(moving_s) as moving_s,
  avg(avg_hr) as avg_hr
from activities
where sport in ('running','trail_running','treadmill')
group by user_id, week_start;
