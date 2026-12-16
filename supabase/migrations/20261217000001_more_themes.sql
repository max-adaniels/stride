-- Four more themes besides Calm (system, light, dark). Existing rows need no change.
alter table public.profiles drop constraint if exists profiles_theme_check;
alter table public.profiles
  add constraint profiles_theme_check
  check (theme in ('system','light','dark','track','night','race','trail'));
