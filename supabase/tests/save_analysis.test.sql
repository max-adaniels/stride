-- save_analysis(): replaces a run's findings and analysis fields in one transaction, refuses another
-- user's run, accepts the 'info' kind, and is callable by service_role only.
-- Runs under `supabase test db` (pgTAP). The same DO block is run against stride-prod inside a
-- rolled-back transaction.
begin;
select plan(1);

do $sa$
declare
  u uuid := '00000000-0000-0000-0000-0000000000d4';
  other uuid := '00000000-0000-0000-0000-0000000000d5';
  act uuid;
  ok boolean;
  n bigint;
  a public.activities;
  two jsonb := '[{"rule_code":"P1","kind":"watch","title":"Pace drifted","explanation":"Second half slower.","suggestion":"Start easier.","evidence":{"drift":0.08},"priority":10},
                 {"rule_code":"I1","kind":"info","title":"No heart rate","explanation":"Not recorded.","suggestion":null,"evidence":{},"priority":90}]';
  one jsonb := '[{"rule_code":"S1","kind":"strength","title":"Steady","explanation":"Even pacing.","suggestion":null,"evidence":{},"priority":20}]';
begin
  insert into auth.users (id, email) values (u, 'd@test.local'), (other, 'e@test.local');
  insert into public.activities (user_id, source, name, started_at, elapsed_s, moving_s, distance_m)
  values (u, 'fit', 'Run', '2026-12-01T04:30:00Z', 1800, 1700, 5000) returning id into act;

  -- Two findings, including an info one: rows stored, fields set, returns true.
  ok := public.save_analysis(u, act, 'solid', 'v1', '["H1"]'::jsonb, array[0,60,900,700,40], two);
  if ok is not true then raise exception 'save_analysis returned % for the owner', ok; end if;
  select count(*) into n from public.findings where activity_id = act and user_id = u;
  if n <> 2 then raise exception 'expected 2 findings, got %', n; end if;
  select count(*) into n from public.findings where activity_id = act and kind = 'info' and engine_version = 'v1';
  if n <> 1 then raise exception 'expected 1 info finding with engine_version v1, got %', n; end if;
  select * into a from public.activities where id = act;
  if a.verdict is distinct from 'solid' then raise exception 'verdict not set (%)', a.verdict; end if;
  if a.engine_version is distinct from 'v1' then raise exception 'engine_version not set (%)', a.engine_version; end if;
  if a.not_assessed is distinct from '["H1"]'::jsonb then raise exception 'not_assessed not set (%)', a.not_assessed; end if;
  if a.hr_zone_seconds is distinct from array[0,60,900,700,40] then raise exception 'hr_zone_seconds not set (%)', a.hr_zone_seconds; end if;
  if a.analysed_at is null then raise exception 'analysed_at not set'; end if;

  -- Saving again replaces the old findings.
  ok := public.save_analysis(u, act, 'strong', 'v2', null, null, one);
  if ok is not true then raise exception 'second save returned %', ok; end if;
  select count(*) into n from public.findings where activity_id = act;
  if n <> 1 then raise exception 'expected 1 finding after re-save, got %', n; end if;
  select * into a from public.activities where id = act;
  if a.verdict is distinct from 'strong' or a.engine_version is distinct from 'v2' then
    raise exception 're-save did not update the run (% / %)', a.verdict, a.engine_version;
  end if;

  -- Another user's id returns false and changes nothing.
  ok := public.save_analysis(other, act, 'needs_attention', 'v3', '["X"]'::jsonb, null, two);
  if ok is not false then raise exception 'save_analysis returned % for a non-owner', ok; end if;
  select count(*) into n from public.findings where activity_id = act;
  if n <> 1 then raise exception 'non-owner call changed findings (%)', n; end if;
  select * into a from public.activities where id = act;
  if a.verdict is distinct from 'strong' or a.engine_version is distinct from 'v2' then
    raise exception 'non-owner call changed the run (% / %)', a.verdict, a.engine_version;
  end if;

  -- anon and authenticated cannot execute it.
  if has_function_privilege('anon', 'public.save_analysis(uuid, uuid, public.verdict, text, jsonb, integer[], jsonb)', 'execute') then
    raise exception 'anon can execute save_analysis';
  end if;
  if has_function_privilege('authenticated', 'public.save_analysis(uuid, uuid, public.verdict, text, jsonb, integer[], jsonb)', 'execute') then
    raise exception 'authenticated can execute save_analysis';
  end if;
  if not has_function_privilege('service_role', 'public.save_analysis(uuid, uuid, public.verdict, text, jsonb, integer[], jsonb)', 'execute') then
    raise exception 'service_role cannot execute save_analysis';
  end if;
end
$sa$;

select ok(true, 'save_analysis replaces findings, refuses non-owners, accepts info, and is service_role only');
select * from finish();
rollback;
