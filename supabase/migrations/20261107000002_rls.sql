alter table profiles          enable row level security;
alter table privacy_zones     enable row level security;
alter table activities        enable row level security;
alter table activity_laps     enable row level security;
alter table activity_segments enable row level security;
alter table activity_splits   enable row level security;
alter table activity_streams  enable row level security;
alter table best_efforts      enable row level security;
alter table findings          enable row level security;
alter table ai_summaries      enable row level security;
alter table import_jobs       enable row level security;
alter table body_measurements enable row level security;

-- Full access on own rows (tables the browser writes directly)
create policy profiles_all on profiles for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy privacy_zones_all on privacy_zones for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy activities_all on activities for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy body_measurements_all on body_measurements for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy import_jobs_rw on import_jobs for select using (user_id = auth.uid());
create policy import_jobs_ins on import_jobs for insert with check (user_id = auth.uid());

-- Read-only from the browser (server writes with the service role)
create policy laps_read on activity_laps for select using (user_id = auth.uid());
create policy segments_read on activity_segments for select using (user_id = auth.uid());
create policy splits_read on activity_splits for select using (user_id = auth.uid());
create policy streams_read on activity_streams for select using (user_id = auth.uid());
create policy best_read on best_efforts for select using (user_id = auth.uid());
create policy findings_read on findings for select using (user_id = auth.uid());
create policy ai_read on ai_summaries for select using (user_id = auth.uid());
create policy ai_delete on ai_summaries for delete using (user_id = auth.uid());
