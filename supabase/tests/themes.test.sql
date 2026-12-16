-- profiles.theme accepts the new themes and still rejects unknown values. Runs under `supabase test db` (pgTAP).
begin;
select plan(2);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e1', 'themes@test.local');

select lives_ok(
  $$ update public.profiles set theme = 'race' where user_id = '00000000-0000-0000-0000-0000000000e1' $$,
  'a profile can choose the race theme'
);

select throws_ok(
  $$ update public.profiles set theme = 'neon' where user_id = '00000000-0000-0000-0000-0000000000e1' $$,
  '23514',
  null,
  'an unknown theme is refused by the check'
);

select * from finish();
rollback;
