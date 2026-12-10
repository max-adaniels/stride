# Phase 4: analysis engine and coaching panel (design)

Date: 2026-12-07. Agreed with the owner in conversation. Source requirements: `docs/01-product-requirements.md` F9 and section 7 (per-run rules); schema in `docs/05-backend-schema.md` and `supabase/migrations/`; voice rules in `docs/04-design-brief.md` section 1.

## Intent

The owner wants each run to answer three things honestly, with the numbers behind it: what went well, what to improve, and what to change next time, summed up in one verdict. The owner mostly runs run/walk sessions on a Forerunner 55, so the feedback has to make sense for run/walk first.

## Goals

- Every run gets findings from rules P1–P4, H1–H4, C1, C2, D1, D2, W1, W2 and a verdict: Strong run, Solid run, Needs attention, Not enough data.
- Each finding has a title, a one-sentence plain explanation, evidence numbers and (where the catalogue gives one) a suggestion.
- A coaching panel on the run page groups findings into "What to improve", "What went well", "Worth knowing", and lists what was not assessed and why.
- Results are stored, so the list badge, and later the dashboard (Phase 6) and AI summary (Phase 7), read them without recomputing.

## Non-goals

- Rules that compare with earlier runs (E1–E3, and W1's "versus earlier similar sessions" part): Phase 5. W1 in this phase reports the session's own pattern only.
- Period rules (T1–T5): Phase 6.
- Editing thresholds in the UI. Thresholds live in one config file.
- Inferring run/walk from speed (see decision 11).

## Anti-goals (failure even if it works)

- A finding without the numbers that triggered it.
- Penalising walk breaks on a run/walk run as if they were slow running.
- Guessing intent: telling the owner an unlabelled run was "too hard for an easy run".
- Medical claims. Anything touching pain or injury only advises seeing a professional.
- Non-deterministic output: the same data must give the same findings, in the same order.

## Decisions made with the owner

1. **Pacing on run/walk runs is judged on the running stretches**, not km splits (km splits mix running and walking).
   - Use the watch's `run` segments from `activity_segments`; ignore stretches under 30 s.
   - Split the running stretches into first and second half by cumulative running distance; a stretch that crosses the midpoint is apportioned by distance (builder may instead assign it to the half holding most of it; say which).
   - **P1 Even pacing:** coefficient of variation of the running stretches' paces under 5 percent (looser than the 3 percent for km splits, because short stretches vary more). Needs at least 4 qualifying stretches.
   - **P2 Fading:** second-half running pace slower than first-half by 5–8 percent (Watch), over 8 percent (Problem). Needs 3 km or more total distance, as in the catalogue.
   - **P3 Negative split:** second-half running pace 2 percent or more faster, with H1-style drift under 5 percent (if heart rate is missing, P3 still applies on pace alone).
   - **P4 Fast start:** first qualifying running stretch more than 8 percent faster than the running average, and P2 triggered.
   - Evidence example: "Running pace: first half 6:02 /km, second half 6:51 /km (+13%)".
   - Runs that are not run/walk use the catalogue's km-split definitions unchanged.
2. **Runs without a run type skip H2, H3, H4**, and the panel shows "Not assessed: effort (no run type set)" with a link to Edit. Saving Edit re-checks the run. W2 still applies (its condition is "run type not tempo/intervals/race", and no type counts as not).
3. **Not enough data:** the verdict is Not enough data when fewer than two rules could be assessed, or the run is under 1 km or under 10 minutes moving time. A manual run with only distance and time always gets it.
4. **Verdict** (from the plan): any Problem gives Needs attention; two or more Strengths and no Watch or Problem gives Strong run; otherwise Solid run. "OK" and info findings count toward neither.
5. **D1 doubtful heart rate** downgrades heart-rate Problems (H1, H2, W2) to Watch, and adds a note to their explanation, so a wrist glitch cannot make the verdict Needs attention.
6. **When analysis runs:** on import; on Edit save; for all runs when heart-rate settings change (max HR, resting HR, zone method or watch bounds); and from a "Re-check all runs" button in Settings. Each run stores `engine_version`; bumping it in the config marks old results stale, and the Settings button re-checks them.
7. **Panel layout:** right-hand column on desktop (the column Phase 3 kept free), below the map on phones. Verdict at the top, then "What to improve", "What went well", "Worth knowing", then the "Not assessed" line. Sketch:

```
┌ Coaching ─────────────────────────┐
│ ● Needs attention                 │
│ What to improve                   │
│  ▲ Running stretches were intense │
│    Running HR 172 bpm = 86% of    │
│    max (200). Try a slower run    │
│    pace or longer walk breaks.    │
│ What went well                    │
│  ✓ Cadence 177 spm while running  │
│ Worth knowing                     │
│  · 10 run / 12 walk stretches,    │
│    running 54% of the time        │
│ Not assessed: effort (no run type │
│ set) · Edit                       │
└───────────────────────────────────┘
```

Grouping: Problem and Watch go under "What to improve"; Strength under "What went well"; OK and info findings (D1, D2, W1, C1 at slow paces) under "Worth knowing". Within a group, order by `priority` then rule code.

## Calls made after the builder check (owner to confirm while reading)

8. **One zone source.** Analysis always uses the profile's zones (`zonesForProfile`), and `save_analysis` recomputes and saves `activities.hr_zone_seconds` with them, so the zone bar and H2–H4 always agree and a settings change updates both. The import route stops preferring the file's zone bounds for zone seconds (the file's bounds stay available as a profile hint, as now). For the owner's watch the two give the same zones today.
9. **"Not assessed" is stored** in a new column `activities.not_assessed jsonb` (list of `{area, reason}`), written by `save_analysis`.
10. **Info findings get their own kind:** the migration adds `info` to `finding_kind`. D1, D2, W1 and C1-at-slow-pace are `info`. Info counts toward no verdict branch. "Worth knowing" shows OK and info.
11. **Speed-based run/walk detection is out of scope** (non-goal for Phase 4). Run/walk comes from the watch's segments only; GPX/TCX runs stay non-run/walk. Revisit if a non-Garmin file ever matters.
12. **"Assessed" means** a rule whose required data was present and whose condition was evaluated, whether or not it produced a finding. W1, P, H, C rules count; D1 and D2 are data-quality checks and do not. So a walk or other non-running activity (D1 and D2 only) is always Not enough data, and a run/walk run without heart rate is judged on W1, pacing and cadence.
13. **Not enough data still shows findings.** The engine computes every rule; the verdict only says the run is too short or thin to sum up. Findings that did fire are saved and shown.

## Approaches considered

- **A. Analyse when a run is saved and store the results (chosen).** A pure module runs on the server at import, Edit save and re-check; it writes `findings` rows and sets `verdict`, `engine_version`, `analysed_at` on the run. Stored results serve the list badge and later phases.
- **B. Analyse on page view, store only the verdict.** Always current and no re-check job, but the list, dashboard and trends would each need their own path to verdicts and findings, and the `findings` table would go unused.
- **Dropped: rules in SQL.** Hard to unit-test, and splits logic across two languages.

## How it fits the existing code

- **Engine:** `src/lib/analysis/` as pure, deterministic TypeScript. Input: the activity row (sport, run type, distance, moving time, is_run_walk, averages), its segments, splits, the stream (`t, dist, hr, cad, spd, lat, lng`), and the owner's zones/max HR (from `zonesForProfile` / `resolveMaxHr`, which already exist). Output: `{ verdict, findings[], notAssessed[] }`, each finding `{ code, kind, title, explanation, evidence, suggestion, priority }`. Thresholds and `ENGINE_VERSION` in one config file (`src/lib/analysis/config.ts`).
- **Non-running activities** (sport not running, trail_running or treadmill) get only heart-rate zone and consistency findings, as F9 says; in this phase that means D1 and D2 only (consistency is a period rule, Phase 6).
- **Writing results:** `findings` is read-only for the signed-in user under RLS. Add a migration with a service-role-only database function, for example `save_analysis(activity_id, user_id, verdict, engine_version, findings jsonb)`, that deletes the run's old findings, inserts the new ones and updates the run in one transaction (same pattern as `import_activity`). Callers use the admin client only after verifying the session and `OWNER_EMAIL` (`requireOwner`), and filter by the verified user id.
- **Hooks:** the import route (`src/app/api/activities/import/route.ts`) after `import_activity` succeeds; the Edit action (`src/app/(app)/activities/[id]/edit/actions.ts`) after saving; the Settings action when heart-rate fields change; a re-check route used by the Settings button.
- **Re-check all:** loads each run's stream from `activity_streams`. With one owner and at most a few hundred runs, process in batches (for example 20 runs per request, the client calling until done) so no request runs long on Vercel. Builder chooses batch size.
- **Panel:** server component on `src/app/(app)/activities/[id]/page.tsx`, reading stored findings. If a run has no stored analysis yet (imported before Phase 4), show "Not checked yet" with a "Check this run" button that runs the same path.
- **Accessibility:** follow the design brief: headings per group, kind shown by text as well as icon and colour, axe check on the run page as in Phase 3.

## Testing

- Unit tests for every rule: passing, failing and missing-data cases (plan acceptance check).
- Run/walk pacing tests built from segment lists, including a stretch crossing the midpoint and stretches under 30 s.
- Verdict tests for each branch, D1 downgrade, and the Not enough data cases.
- Determinism: same input twice gives deep-equal output, findings in the same order.
- The owner's real run (local only, never committed): a script like `scripts/inspect-fit.ts` that prints the findings, for a common-sense check.
- Wording checked against the voice rules; no finding without evidence numbers (a test that every finding's `evidence` is non-empty).

## Left to the builder

- Exact titles, explanations and suggestions within the voice rules (owner reviews them).
- Priority numbers, and file layout inside `src/lib/analysis/`.
- Batch size and progress display for re-check all.
- The stretch-crossing-midpoint method (decision 1), stated in a comment.
- How H1 is computed on run/walk runs (efficiency on running stretches after the first 10 minutes, first versus second half), following the catalogue.
