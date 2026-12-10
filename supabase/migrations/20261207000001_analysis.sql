-- Phase 4 analysis engine: an informational finding kind, the list of rules the engine could not
-- assess for a run, and save_analysis(), which replaces a run's findings and analysis fields in one
-- transaction. Called by the analysis code with the service role; p_user comes from the signed-in
-- session, never from input.
alter type public.finding_kind add value if not exists 'info';

alter table public.activities add column not_assessed jsonb;

create or replace function public.save_analysis(
  p_user uuid,
  p_activity uuid,
  p_verdict public.verdict,
  p_engine_version text,
  p_not_assessed jsonb,
  p_hr_zone_seconds integer[],
  p_findings jsonb
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.activities a where a.id = p_activity and a.user_id = p_user for update;
  if not found then
    return false;
  end if;

  delete from public.findings f where f.activity_id = p_activity and f.user_id = p_user;

  insert into public.findings
    (user_id, activity_id, rule_code, kind, title, explanation, suggestion, evidence, priority, engine_version)
  select p_user, p_activity, e.val->>'rule_code', (e.val->>'kind')::public.finding_kind,
    e.val->>'title', e.val->>'explanation', e.val->>'suggestion',
    coalesce(e.val->'evidence', '{}'::jsonb), coalesce((e.val->>'priority')::smallint, 50::smallint),
    p_engine_version
  from jsonb_array_elements(coalesce(p_findings, '[]'::jsonb)) as e(val);

  update public.activities
  set verdict = p_verdict,
    engine_version = p_engine_version,
    not_assessed = p_not_assessed,
    hr_zone_seconds = p_hr_zone_seconds,
    analysed_at = now()
  where id = p_activity and user_id = p_user;

  return true;
end;
$$;

revoke all on function public.save_analysis(uuid, uuid, public.verdict, text, jsonb, integer[], jsonb)
  from public, anon, authenticated;
grant execute on function public.save_analysis(uuid, uuid, public.verdict, text, jsonb, integer[], jsonb)
  to service_role;
