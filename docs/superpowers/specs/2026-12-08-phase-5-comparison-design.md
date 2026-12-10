# Phase 5: comparison with earlier runs (design)

Date: 2026-12-08. Agreed with the owner in conversation. Source requirements: `docs/01-product-requirements.md` F10, rules E1–E3 and W1 (section 7); `docs/03-app-flow.md` (Activity detail comparison panel, `/compare`); `docs/06-implementation-plan.md` Phase 5. Builds on Phase 4 (`docs/superpowers/specs/2026-12-07-phase-4-analysis-and-coaching-design.md`).

## Intent

After a run, the owner wants to know **whether they are getting fitter compared with earlier runs**. They judge that mainly by three things: their **fastest 1 km**, their **fastest 5 km**, and their **times on routes they repeat**. The owner mostly runs run/walk sessions on a Forerunner 55.

## Goals

- A comparison panel on each run: against the most recent similar run, the best similar run, and the average of the last five similar runs, with plain text saying whether each change is meaningful or normal day-to-day variation.
- Personal bests earned in the run (1 km, 1 mile, 5 km, 10 km, longest), shown in the panel and as an E1 Strength finding.
- Same-route matching: time on this route against earlier runs of the same route.
- Rules E2 (fitter) and E3 (slower and harder) and W1's comparison part (running share up or down), stored as findings so they count toward the verdict.
- A `/compare` page for any two runs, with a delta table, a split-by-split overlay chart and a written summary.

## Priority (owner)

1. Comparison panel with personal bests and same-route times.
2. E1–E3 and W1-comparison findings.
3. `/compare` page with the overlay chart.

The plan should order tasks this way so the most useful part lands first.

## Non-goals

- Trends over weeks, period rules T1–T5, dashboard: Phase 6.
- Inferring run/walk from speed (still out of scope, Phase 4 decision 11).
- Editing matching thresholds in the UI (they live in the analysis config).

## Anti-goals

- Calling a change under 2 percent pace an improvement or a decline. It is normal variation and the text says so.
- A comparison or finding without the numbers behind it.
- Comparing a run with runs that happened after it (a re-check of an old run must only look at earlier runs).
- Medical claims. E3 suggests rest; it does not diagnose.

## Decisions made with the owner

1. **"Faster" means whole-session time, walk breaks included** (owner chose this over running-pace-only). Best efforts stay as they are computed today (fastest stretch of the whole recording, walks included, as Garmin does). Route times use the total time on the route. E2 and E3 use whole-session pace and whole-session average heart rate.
   - This departs from F10's line "for run/walk activities the comparison uses run-segment pace … not the blended pace". The owner's reason: walking less is also getting fitter, and whole-session time captures both.
   - The panel still shows running pace, share of time running and running heart rate as extra rows on run/walk runs, because W1's comparison needs running share and they help explain a change.
2. **Approach A:** the comparison panel is worked out when the run page is opened, from summary numbers already stored per run; E1, E2, E3 and W3 (running-share comparison) are computed by the Phase 4 engine when a run is checked and stored as findings. (B, storing every comparison in a new table, was rejected as more code and more ways to go stale for a few hundred runs; C, computing findings on view, was rejected because findings would not count toward the verdict or be visible to the list, dashboard or AI summary.)

## Calls made by the designer (owner to check while reading)

3. **Similar runs:** same sport, distance within 15 percent, **started before this run** (never later). Manual runs count; a metric they lack (heart rate, cadence) is skipped for that comparison. Run/walk and continuous runs are compared together, because under decision 1 both are measured the same way; run/walk rows are labelled.
4. **Same route:** similar run whose start is within 200 m of this run's start (`start_lat`, `start_lng`) and whose distance is within 10 percent. Runs without GPS never match a route. Route time is moving time (`moving_s`), so a pause at a crossing does not count against it.
5. **The three comparisons:** "most recent" is the latest earlier similar run; "best" is the earlier similar run with the fastest whole-session pace; "last 5 average" is the mean of the five most recent earlier similar runs (fewer if fewer exist, as long as there are at least two). Metrics: time, pace, average heart rate, efficiency (metres per heartbeat, higher is better, as in F10 "pace per heartbeat"), cadence; plus running pace, running share and running heart rate for run/walk runs.
6. **Not enough similar runs:** fewer than two earlier similar runs → the panel says how many exist and how many more are needed, and E2, E3 and W3 are listed under "Not assessed: comparison (needs 2 similar earlier runs, has N)". E1 does not need similar runs.
7. **Noise:** pace change under 2 percent (either way) is described as "within normal variation". Heart-rate change of 3 bpm or less is described the same way (matches E3's 3 bpm threshold).
8. **E1 personal best:** a best effort in this run faster than the same distance in **every earlier run** (any distance band; "longest" means further than every earlier run). The first run ever is not a personal best (nothing to beat). One finding per run listing all bests earned, so it does not crowd the panel.
9. **E2 and E3:** against the last-5 average of similar runs. E2: pace faster by over 2 percent and average heart rate equal or lower → Strength "fitter". E3: pace slower by over 2 percent and average heart rate higher by over 3 bpm → Watch "possible fatigue, heat or illness; consider rest". Both need heart rate in this run and in the comparison runs; otherwise not assessed.
10. **W1 comparison:** on a run/walk run, running share against the average of the last five similar run/walk runs: up 5 points or more → Strength; down 5 points or more → OK, noted. Needs at least two similar earlier run/walk runs.
11. **Engine version:** bump `ENGINE_VERSION` (for example to 4.1.0) so existing results show as stale and "Re-check all runs" adds the new findings.
12. **Which time is "whole-session":** `moving_s`, the same field `avg_pace_s_per_km` already uses. On a run/walk run the watch is moving during walk breaks, so walks are included; only true stops (auto-pause) are left out. Route time uses the same field, so pace and route time always agree.
13. **Averages and "best":** the last-5 average pace is total moving time divided by total distance of those runs (not a mean of paces); average heart rate and cadence are time-weighted means. "Best similar run" is the fastest pace. Pace is the headline in every comparison; time is shown but secondary, because similar runs can differ in distance by up to 15 percent. The 2 percent noise rule applies to pace.
14. **Efficiency:** metres per heartbeat = `distance_m / (avg_hr × moving_s / 60)`; higher is better. Not stored; computed where needed.
15. **Assessed and verdict (extends Phase 4 decision 12):** E1 counts as assessed when at least one earlier run exists; E2, E3 and the running-share comparison count as assessed when their data exists (decisions 6, 9, 10). They join the verdict like any other rule: an E3 Watch can turn Strong into Solid, an E1 or E2 Strength can help reach Strong. Existing Phase 4 verdict tests stay valid because their inputs have no earlier runs.
16. **Running share comparison is its own finding**, code `W3` ("running share versus earlier sessions"), so W1 stays the session summary (info) and W3 carries Strength or OK. One finding at most.
17. **E1 data:** from the stored `best_efforts` rows. A run with no row for a label (manual runs, runs too short) has no effort for that label. A best must be strictly faster than the stored value (0.1 s precision); equal is not a best. "Longest" compares `value_m`. All imported runs already have best efforts, so no backfill.
18. **"Earlier":** strictly earlier `started_at`. Two runs with the same start time do not compare with each other.
19. **Sports:** E1–E3 and W3 apply to running sports only (running, trail running, treadmill), like Phase 4's rules; other sports keep D1/D2 only. "Same sport" means the same `sport` value. `/compare` allows any two runs and warns when sports differ.
20. **Same route with one earlier run:** shown. Route times are what the owner asked for, and one earlier run on the same route is a fair comparison. The two-run minimum (decision 6) applies only to the similar-run averages and to E2, E3 and W3.
21. **Panel and findings can disagree** after an import of older runs until a re-check (decision 23). Accepted: the panel is always current, and the existing stale state plus the import hint point to "Re-check all runs".
22. **Engine input:** one loader returns the earlier similar runs (most recent first, enough for the last five, the best and same-route matches) and the per-label earlier best efforts (minimum per label over all earlier running runs, which can be done in SQL). `makeInput` gets an empty default so existing tests are unchanged.
23. **Importing older runs later:** a run's E findings depend on earlier runs, so importing history after the fact can change them. After an import that adds runs older than the newest existing run, the import result suggests "Re-check all runs" (the button already exists). No automatic cascade.

## How it fits the existing code

- **Data already stored:** `activities` has `sport`, `started_at`, `distance_m`, `moving_s`, `elapsed_s`, `avg_pace_s_per_km`, `avg_hr`, `avg_cadence_spm`, `start_lat`, `start_lng`, `is_run_walk`; `best_efforts` holds per-run 1 km, 1 mile, 5 km, 10 km and longest; `activity_segments` holds run/walk segments (for running pace, share and heart rate); `splits` holds per-km splits (for the overlay chart).
- **Comparison logic:** pure functions in `src/lib/analysis/` (or a sibling `src/lib/comparison/`; builder's call): similar-run and same-route matching, deltas, noise wording. One server loader fetches the earlier candidate runs' summaries in one query (filtered by user, sport, distance band and `started_at <` this run), plus their best efforts and, for run/walk, segment summaries.
- **Engine input:** `loadAnalysisInput` gains the earlier-runs summary (same loader), so `analyseActivity` stays pure and E1–E3 and W1-comparison are rules like the others. Re-check of an old run uses only runs before it.
- **Panel:** server component on the run page, placed per `docs/03-app-flow.md` (after the coaching panel and AI block, before the charts) and following the layout from the Phase 4 and activity-UI work. Each comparison row links to `/compare?a=<this>&b=<other>`.
- **`/compare` page:** two pickers (query params `a`, `b`; suggestions are similar runs), delta table, split-by-split overlay chart (reuse the Phase 3 chart components), written summary (meaningful vs normal variation), links to both runs; states per app flow: nothing selected, one selected, no similar runs, different sports (warning).
- **Security:** read paths use the signed-in user's client under RLS; writes stay in `save_analysis` via the service role, as in Phase 4.

## Testing

- Unit tests for matching (distance band edges at exactly 15 and 10 percent, 200 m start edge, later runs excluded, no-GPS runs never match a route), deltas, noise wording at exactly 2 percent and 3 bpm, and each new rule's pass, fail and missing-data cases.
- E1: first run gets no best; a tie is not a best; several bests in one run give one finding.
- Not-enough-data state with 0 and 1 similar runs.
- Seeded-data test that a re-check of an older run ignores later runs.
- Component and axe tests for the panel and `/compare`.
- The owner's own check once more runs are imported.

## Left to the builder

- File layout, query shape, and whether matching lives in `analysis/` or its own folder.
- Exact wording within the voice rules (owner reviews before deploy, as in Phase 4).
- Finding priorities for E1–E3 and W1-comparison relative to Phase 4's.
- Overlay chart details (by distance, per-km splits; run/walk shading optional).
- How the import result words the "Re-check all runs" suggestion.
