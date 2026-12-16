-- New accounts get a profile row from a trigger; hit_rate_limit() counts requests per key in fixed
-- windows and is callable by service_role only. Runs under `supabase test db` (pgTAP).
begin;
select plan(6);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d4', 'new@test.local');

select is(
  (select count(*) from public.profiles where user_id = '00000000-0000-0000-0000-0000000000d4'),
  1::bigint,
  'a new auth user gets exactly one profile row'
);

select is(
  array[
    public.hit_rate_limit('t:x', 2, 60),
    public.hit_rate_limit('t:x', 2, 60),
    public.hit_rate_limit('t:x', 2, 60)
  ],
  array[true, true, false],
  'the third hit in a window of limit 2 is refused'
);

select ok(public.hit_rate_limit('t:y', 2, 60), 'another key has its own count');

select ok(
  not has_function_privilege('authenticated', 'public.hit_rate_limit(text,int,int)', 'execute')
  and not has_function_privilege('anon', 'public.hit_rate_limit(text,int,int)', 'execute'),
  'browser roles cannot call hit_rate_limit'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.rate_limits'::regclass),
  'rate_limits has row-level security on'
);

select is(
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'rate_limits'),
  0::bigint,
  'rate_limits has no policies (no browser access)'
);

select * from finish();
rollback;
