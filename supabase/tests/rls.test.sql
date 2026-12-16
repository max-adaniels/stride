-- Row-level security: a second user must not read or write the owner's rows.
-- Runs under `supabase test db` (pgTAP). The same DO block is run against
-- stride-prod inside a rolled-back transaction.
begin;
select plan(1);

do $rls$
declare
  a uuid := '00000000-0000-0000-0000-0000000000a1';
  b uuid := '00000000-0000-0000-0000-0000000000b2';
  t text;
  n bigint;
begin
  -- Fixtures as the database owner: user A owns one row in each browser-writable table.
  insert into auth.users (id, email) values (a, 'a@test.local'), (b, 'b@test.local');
  -- The on_auth_user_created trigger gives both users a profile; B keeps none, so B sees zero rows.
  delete from public.profiles where user_id = b;
  insert into public.activities (user_id, source, name, started_at, elapsed_s, moving_s, distance_m)
    values (a, 'manual', 'A run', now(), 1800, 1800, 5000);
  insert into public.import_jobs (user_id, method) values (a, 'files');
  insert into public.body_measurements (user_id, measured_on, weight_kg) values (a, current_date, 70);
  insert into public.privacy_zones (user_id, label, lat, lng, radius_m) values (a, 'Home', -26.2, 28.0, 200);
  insert into storage.objects (bucket_id, name, owner) values ('fit-originals', a::text || '/x.fit', a);

  -- As user B: nothing of A's is visible.
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  foreach t in array array['profiles','privacy_zones','activities','import_jobs','body_measurements','weekly_stats'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 0 then raise exception 'B can read % row(s) in %', n, t; end if;
  end loop;
  select count(*) into n from storage.objects where bucket_id = 'fit-originals';
  if n <> 0 then raise exception 'B can read % stored file(s)', n; end if;

  -- As user B: cannot write rows that belong to A.
  begin
    insert into public.profiles (user_id) values (a);
    raise exception 'B inserted a profile for A';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.activities (user_id, source, name, started_at, elapsed_s, moving_s, distance_m)
      values (a, 'manual', 'forged', now(), 60, 60, 100);
    raise exception 'B inserted an activity for A';
  exception when insufficient_privilege then null;
  end;

  -- As user A: own rows are visible (positive control, so the zeros above mean something).
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  foreach t in array array['profiles','privacy_zones','activities','import_jobs','body_measurements'] loop
    execute format('select count(*) from public.%I', t) into n;
    if n <> 1 then raise exception 'A sees % row(s) in %, expected 1', n, t; end if;
  end loop;
  select count(*) into n from storage.objects where bucket_id = 'fit-originals';
  if n <> 1 then raise exception 'A sees % stored file(s), expected 1', n; end if;

  -- As a visitor (anon): nothing readable.
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  foreach t in array array['profiles','activities'] loop
    begin
      execute format('select count(*) from public.%I', t) into n;
      if n <> 0 then raise exception 'anon can read % row(s) in %', n, t; end if;
    exception when insufficient_privilege then null;
    end;
  end loop;

  reset role;
end
$rls$;

select ok(true, 'RLS isolates user B and anon from user A');
select * from finish();
rollback;
