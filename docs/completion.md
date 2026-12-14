# Stride: completion log

Last updated 2026-12-08. This file records what has been built and verified so far. It holds no secrets.

## Status at a glance

| Phase | Scope                        | State                                                            |
| ----- | ---------------------------- | ---------------------------------------------------------------- |
| 0     | Project shell, CI, deploy    | Done                                                             |
| 1     | Data foundation and sign-in  | Done and verified live                                           |
| 2     | Import pipeline (FIT files)  | Done and verified live 2026-11-08                                |
| 3     | Activity views and map       | Done and verified live 2026-12-07; 1,000-run load check deferred |
| 4     | Analysis and coaching        | Done and verified live 2026-12-08                                |
| 5     | Comparison with earlier runs | Done; live import checked 2026-12-08                             |
| 6     | Dashboard and trends         | Done; checked live 2026-12-10                                    |
| 7a    | Body log and weekly streak   | Done; checked live 2026-12-10                                    |
| 7b    | Delete and export            | Done; export checked live 2026-12-10                             |
| 7c    | Privacy zones                | Done; hiding checked live 2026-12-10                             |
| 7d    | AI summary                   | Skipped by the owner 2026-12-12 (needs a paid API key)           |
| 8a    | Installable app and offline  | Done; checked on the phone 2026-12-12                            |
| 8b    | Headers, backup, README      | Done; policy checked live and enforced 2026-12-12                |
| 8c    | Journeys, a11y, Lighthouse   | Done 2026-12-12; phone performance below 90 (see 8c)             |

Live site: https://stride-vert-psi.vercel.app/
Repository: https://github.com/max-adaniels/stride

## Phase 0: shell, CI, deploy

- Next.js 15 (App Router), React 19, TypeScript, Tailwind 4.
- Vitest for unit tests, Playwright for end-to-end tests, ESLint and Prettier.
- GitHub Actions CI with `checks` and `e2e` jobs (plus `db` added in Phase 1).
- Deployed on Vercel from the `main` branch.
- Fonts (Inter, Manrope) are self-hosted with `next/font/local`, because `next/font/google` failed in CI. Licences are in `src/app/fonts/`.

## Phase 1: data foundation and sign-in

### Database (Supabase project `stride-prod`)

- Four migrations in `supabase/migrations/`: schema, row-level security, storage bucket `fit-originals`, and a hardening fix (`set_updated_at` runs with an empty `search_path`).
- All four are applied to production.
- RLS is proven by `supabase/tests/rls.test.sql`: another signed-in user and an anonymous caller cannot read or write the owner's rows. It passed on production (run in a rolled-back transaction) and runs in CI in the `db` job.
- Generated types are in `src/lib/supabase/database.types.ts`.

### Sign-in and owner lock

- Magic-link sign-in (PKCE) through `@supabase/ssr`: `/login`, `/auth/callback`, `/auth/signout`.
- Middleware checks `getUser()` and decides allow, redirect to login, or deny. It fails closed if `OWNER_EMAIL` is not set.
- The login form gives the same neutral message whatever the email, and shows a clear message for an expired link.

### Settings

- `/settings` stores profile data (age, resting and max heart rate, optional watch zone bounds) with Zod validation.
- Heart-rate zones are computed in `src/lib/hr-zones.ts`: from the watch bounds if given, otherwise 50 to 100 percent of max in 10 percent steps, with a resting-HR (reserve) option. Max HR is estimated as round(208 - 0.7 x age) when not entered.
- The live zone preview only uses values inside the field limits, so half-typed input never shows nonsense.
- Verified on the live site: Settings loads and saves correctly.

### Tests

- 72 unit tests and 30 end-to-end tests passing locally; CI `checks` and `e2e` green.

### Review outcome

- Fixed: zone preview with half-typed values; README claim that the database blocks other users (it is the RLS policies plus disabled sign-ups).
- Rulings: no owner-email RLS policy (would hardcode the address; disabling sign-ups does the same job); signed-out shell e2e tests dropped; CI database test is a DO block, not pgTAP assertions.
- Deferred minor items:
  - The callback returns a 500 if Supabase env vars are missing.
  - Server actions do not re-check `isOwnerEmail`; add this to any future service-role action.
  - A magic link opened in a different browser shows "expired"; add a README line.

## Owner steps (done 2026-11-07)

1. Turned off "Allow new users to sign up" in Supabase. Only the existing owner account can sign in now.
2. Deleted the old, paused Supabase project.

Standing rule: never put the service role key in the repo or in chat; keep it only in Vercel environment variables.

## Phase 2: import pipeline (built 2026-11-07)

What exists now:

- **Readers:** FIT (`@garmin/fitsdk`), GPX and TCX (`fast-xml-parser`), zips (`fflate`, nested up to 4 deep). Synthetic Forerunner 55 run/walk fixture built with the SDK encoder.
- **Computation:** 1 km splits, best efforts (1 km, 1 mi, 5 km, 10 km, longest), heart-rate zone seconds, simplified route.
- **Import page** `/import`: three methods with step-by-step help, drop zone, remembered watch folder, progress and Cancel, per-file results, summary, and an offer to use the watch's max/resting heart rate, height and sex (weight shown, not saved).
- **Server:** owner-only routes for import, signed upload URL and import jobs; the `import_activity` database function (service role only) saves a run with laps, segments, splits and best efforts in one transaction; duplicates by hash, Garmin id, or start and moving time.
- **Manual entry** `/activities/new`: live pace, inline errors, values kept after errors, time zone applied from the profile.
- **Local check:** `scripts/inspect-fit.ts`.
- **Tests:** 258 unit and component tests passing; typecheck, lint and build clean.

Rulings made: zone seconds skip gaps over 60 s; a final split under 1 m is dropped; only the first session of a multi-session FIT file is read; GPX/TCX default names use the UTC hour; the 25 MB cap applies to activity files, not zips; zone choice order is profile reserve method, then watch bounds, then profile max; an import needs a job owned by the user; a null result from `import_activity` means "already imported".

Note: `docs/02-technical-requirements.md` is not in this repository, so its section 3 was not updated; record the real Garmin export layout here after the owner's live check.

### Owner checks (all passed 2026-11-08)

The owner ran the inspector on the real file and compared it with Garmin Connect; imported on the live site; re-imported (already imported); fake `.fit` failed alone; large zip stayed responsive with Cancel working; manual run saved. Found and fixed on the way: the import worker used relative API URLs, which some browsers cannot resolve inside a worker (commit a17fb64; the worker now uses the site origin).

## Phase 3: activity views and map (built 2026-11-08)

What exists now:

- **`/activities`:** newest first, 30 at a time with a "Load more" link, filters in the URL (search, dates, run type, distance range, source), route thumbnails, verdict badge when a verdict exists, empty, no-results and error states. The list query never reads time-series data.
- **`/activities/[id]`:** headline stats, linked charts (pace, heart rate with zone bands, elevation, cadence; about 600 points each, walking shaded on run/walk runs, hidden text summaries), route map with plain, pace and heart-rate colouring and a legend, hover sync between charts and map, heart-rate zone bar, run/walk segments (run/walk runs only), splits (fastest and slowest tagged in text), laps, not-found, manual-run and no-route states.
- **`/activities/[id]/edit`:** name, run type, effort and notes for any run.
- **Helpers (pure, tested):** `src/lib/format.ts`, `src/lib/charts/*` (LTTB, series, summaries), `src/lib/map/*` (thumbnail, route colouring, map data, style), `src/lib/activities/*` (filters, list, detail, edit).
- **Tests:** 393 unit and component tests, 34 end-to-end tests, an accessibility check (axe) on the list, detail and edit pages, plus a guard test proving axe really reports violations.

Rulings made: `listActivities` returns an `error` message so the page can show an error state; the edit page changes only name, run type, effort and notes (editing a manual run's distance, time and heart-rate fields is deferred); heart-rate zones for the detail page come from the owner's profile (reserve method falls back to percent of maximum when resting heart rate is missing); chart and map data are thinned on the server (600 chart points, 1,500 route samples) so a 3-hour run sends well under a megabyte; the Vitest PostCSS config is inline so CSS imports do not load Next's.

### Map tiles

The map uses OpenStreetMap raster tiles until `NEXT_PUBLIC_MAPTILER_KEY` is set. To switch to MapTiler: create a free key, restrict it to `https://stride-vert-psi.vercel.app` and `http://localhost:3000`, and add it in Vercel (Production and Preview) and `.env.local`. No code change is needed. OpenStreetMap's tile servers are meant for light use; a private one-person app is fine.

### Live check (2026-12-07)

Checked on the live site with the real Forerunner 55 run: stats match the inspector and Garmin; map colouring (plain, pace, heart rate) works; hovering a chart moves the marker along the route; splits, laps and run/walk segments show; Edit saves and returns to the run; list filters and the no-results state work; no console errors. Not checked: a manual run (none exists yet).

Found and fixed: the zone bar put the whole run in Z1. The Forerunner 55 writes `hrZoneHighBoundary` in bpm while labelling `hrCalcType` as `percentMaxHr`, and the parser treated the values as percentages, giving zones far above any real heart rate. The parser now always reads them as bpm (commit 0059967); the fixture writes bpm like the real watch. The one stored run's zone seconds were corrected by hand, to within about 10 s per zone of the watch's own totals. Also: `npm audit fix` for cross-spawn, fast-xml-parser and minimatch (commit 26acfd8), which had failed CI's audit step.

Minor, not fixed: the cadence chart axis starts at -10; some very short "Stand" segments show a pace while others show "–"; saving the edit page takes 3 to 6 s.

Deferred: the 1,000-run load check (`scripts/seed-activities.ts`, `/activities` under 2 s). It needs a local or preview database, which is not set up; run it before history grows large. Never against production.

Review outcome (fixed, each with a failing test first): From and To filters now use the owner's time zone instead of UTC; a failed database query on the detail page now raises an error page instead of looking like "not found" or empty data; hovering a route with no distance samples no longer throws; a heart-rate reading in a gap between zones takes the lower zone instead of Z5; the list uses the run's stored time zone like the detail page; the seed script validates `--user` and `--count` and refuses to run without `--confirm <project host>`. Also fixed a flaky form test (it asserted before the form restored typed values).

Deferred minor items from the review: hovering re-renders all four charts (fine in practice; split the cursor into its own subscriber if it ever feels slow); toggling light/dark rebuilds the map (use `setStyle` later); missing runs return a 200 page rather than a real 404; kilometre markers come from the full stream while the line uses the thinned one (markers are the more accurate of the two). Earlier items: editing a manual run's measured fields; Load more reloads the page rather than appending; the map is not sticky beside the charts on desktop yet (the right-hand column is kept for coaching panels in Phase 4); privacy zones arrive in Phase 7, so maps and thumbnails show the full route for now.

## Phase 4: analysis and coaching (built 2026-12-07)

Design: `docs/superpowers/specs/2026-12-07-phase-4-analysis-and-coaching-design.md`. Plan: `docs/superpowers/plans/2026-12-07-phase-4-analysis-and-coaching.md`.

What exists now:

- **Engine** (`src/lib/analysis/`, pure and deterministic, `ENGINE_VERSION` 4.0.0): rules P1–P4, H1–H4, C1, C2, D1, D2, W1, W2; verdicts Strong run, Solid run, Needs attention, Not enough data. Thresholds live in `config.ts`.
- **Saving:** migration `20261207000001_analysis.sql` adds the `info` finding kind, `activities.not_assessed`, and `save_analysis` (service role only, locks the run row, replaces findings and recomputes zone seconds in one transaction).
- **When runs are checked:** on import, Edit save, new manual run, any heart-rate settings change (max HR, resting HR, zone method, birth year), the "Re-check all runs" button in Settings, and "Check this run" / "Check again" on the run page.
- **Coaching panel** on the run page: verdict, "What to improve", "What went well", "Worth knowing", and a "Not assessed" line (links to Edit when no run type is set). Right-hand sticky column on desktop; below the map on phones.
- **Local check:** `npx tsx scripts/analyse-fit.ts <file.fit>` prints the findings.
- **Tests:** 645 unit and component tests (including axe on the panel), 34 end-to-end tests; lint, typecheck, build and audit clean.

Decisions (owner, from the design): 1 run/walk pacing uses running stretches of 30 s or more; 2 runs without a run type skip H2–H4; 3 Not enough data under 2 assessed rules, 1 km or 10 min; 4 verdict rules; 5 doubtful heart rate (D1) softens heart-rate Problems to Watch; 6 when re-checks run; 7 panel layout; 8 profile zones only; 9 `not_assessed` stored; 10 `info` kind; 11 no speed-based run/walk detection; 12 D1/D2 do not count as assessed; 13 Not enough data still shows findings.

Decided during the build: wording reviewed by the owner (paces as m:ss /km, "Good cadence", H2 title names the run type); on run/walk runs D1's heart-rate-locked-to-cadence check looks only at walk breaks (running HR and cadence are naturally close); continuous runs count moving time only (speed under 0.5 m/s is a stop) for half and opening paces.

Real-run check (local script, on my first real run): Needs attention with P2 Problem, W2 Watch, H1 Strength, C1 OK and W1 info; effort not assessed (no run type).

### Live check (2026-12-08)

The owner applied the migration (PR #1 merged), confirmed max HR in Settings, and pressed "Check this run" on the real run. The stored result matches the script: Needs attention with P2, W2, H1, C1 and W1, effort not assessed, and the hand-corrected zone seconds unchanged. One small difference: H1 drift differs by 0.4 points between the live check and the script (the live check reads the stored stream, the script the file); not explained yet, and it does not change the finding. The run page layout and collapsible tables were improved afterwards (PR #2).

Deferred minor items: extra boundary and mask tests for the rules; the run/walk `NOT_ASSESSED` object is shared by reference (nothing mutates it); D1 counts long gaps inside walk breaks; `analyse-fit --run-type` is not validated; each save makes a second `getUser` call; any profile save marks all runs stale (harmless count); a network failure counting runs breaks the Settings page; percent evidence is not rounded by the panel (the engine rounds); an estimated max HR changes on 1 January without marking runs stale; continuous-run average pace divides stream moving time by the summary distance (skewed only if a stream is truncated); any Settings save resets the re-check progress display.

## Phase 5: comparison with earlier runs (built 2026-12-08)

Design: `docs/superpowers/specs/2026-12-08-phase-5-comparison-design.md`. Plan: `docs/superpowers/plans/2026-12-08-phase-5-comparison.md`. Merged as PR #3. No migration.

What exists now:

- **Comparison core** (`src/lib/comparison/`, pure and tested): similar runs (same sport, distance within 15 percent, strictly earlier start), same route (also start within 200 m and distance within 10 percent), last-5 average (pace from total time over total distance, heart rate and cadence weighted by time, needs 2 runs), best similar run, change wording ("2.8% faster", "within normal variation" under 2 percent or 3 bpm), efficiency (metres per heartbeat).
- **Loader** (`load.ts`): earlier similar runs, earlier personal bests (one ordered query per distance, so the 1,000-row API limit never hides the real best), running numbers for run/walk runs, recent runs and per-km splits for `/compare`. Every query filters by user id.
- **Engine 4.1.0:** new rules E1 New personal best, E2 Faster at the same effort, E3 Slower and working harder, W3 Running more/less of the session, for running sports only. Too few similar runs adds "comparison: needs 2 similar earlier runs, has N" to Not assessed.
- **Comparison panel** on the run page: vs most recent similar run, vs best similar run, vs last-5 average, same-route times, new personal bests; each single-run block links to `/compare`. "Compare with another run" button in the run header.
- **`/compare`:** plain GET pickers (similar runs suggested first, then the 50 most recent), difference table, summary sentence, pace-per-km overlay chart with a hidden table for screen readers; clear messages for an unknown, malformed or identical run and for different sports.
- **Import:** suggests "Re-check all runs" when imported runs are older than runs already saved.
- **Line endings:** `.gitattributes` (`* text=auto eol=lf`) so local Prettier and the pre-push check match CI on Windows.
- **Tests:** 783 unit and component tests (axe on the panel, `/compare` and the overlay chart), 34 end-to-end tests; lint, typecheck, Prettier, build and audit clean.

Decisions (owner): "faster" means whole-session pace from moving time, walk breaks included; route time is moving time; personal bests compare against all earlier running runs; panel computed on view, E findings stored; wording reviewed and approved, with the no-similar-runs line changed to "Comparisons start after your next run of about this distance."

Decided during the build: a first effort at a new distance counts as a personal best when at least one earlier running run exists; the last-5 average leaves out time and efficiency; running share matches W1; E2 and E3 each count as an assessed rule; W3 is silent with fewer than 2 run/walk similar runs; the panel is a plain section, not collapsible; comparison dates show in UTC; the import hint also fires when the later run is a walk or ride; E3 rounds the heart-rate change before comparing it with 3 bpm.

Review outcome (fixed, each with a failing test first): personal-best baselines could miss the true best once history passed about 200 runs (1,000-row API limit); W3 ignored run/walk runs older than the five most recent similar runs.

### Live check (2026-12-08)

The owner imported two more real runs. Both were saved with engine 4.1.0 and their stored findings match a local check with the same code: the first with P2, P1, C1, D2 and W1, comparison not assessed (0 similar runs); the second with P3, C1 and W1, comparison not assessed (1 similar run). Locally the second run's panel compares it with the first: faster overall, mainly from running a larger share of the session. Not yet checked: the panel and `/compare` in the browser, and the oldest run still shows engine 4.0.0 until "Re-check all runs" is pressed.

Deferred minor items: a manual run can reach a verdict from E1–E3 alone; the panel's similar-run count includes runs without a pace, so the last-5 block can be missing without explanation; a failed comparison query fails the whole run page and analysis instead of dropping the comparison; the test that a re-check ignores later runs uses mocks, not seeded data; an empty `.claude/worktrees/activity-ui` folder is left after removing that worktree (a program held it open).

## Phase 6: dashboard and trends (built 2026-12-10)

Plan (with the decisions, which the owner chose not to review): `docs/superpowers/plans/2026-12-10-phase-6-dashboard-and-trends.md`. No migration.

What exists now:

- **Trends core** (`src/lib/trends/`, pure and tested): local dates in the profile time zone, weeks starting Monday, weekly or monthly buckets (distance, time, runs, pace from totals, time-weighted heart rate, zone seconds, efficiency in metres per heartbeat), the Dashboard numbers (this week, last week, 8 weeks, streak, rest days) and the period rules.
- **Period rules T1–T5** (thresholds in `PERIOD` in `config.ts`), worked out on every view and never stored: T1 runs per week and gaps over 7 days (including since the last run); T2 last week against the 4 before; T3 time in zones 1 and 2 over whole sessions; T4 metres per heartbeat, last 4 weeks against the 4 before (running stretches for run/walk runs); T5 five or more days in a row. T1–T4 use complete weeks only; T5 also counts the current week. Under 4 complete weeks the page says how many more are needed.
- **Loader** (`load.ts`): runs from a date, paged past 1,000 rows, with running numbers for run/walk runs; the last run with its most important finding; the current best at each distance (one ordered query per distance). Every query filters by user id.
- **Dashboard (`/`):** this week against last week, the 8-week distance bars, last run (route, stats, verdict, top finding), streak and rest, personal bests; a welcome screen with "Import runs" when there are no runs. It loads only its 8 weeks of runs.
- **Trends (`/trends`):** ranges 4 weeks, 12 weeks, 1 year and all (plain links, `?range=`); "Coaching for this range" with "What to change", "What's working", "Worth knowing" and "Not assessed"; charts for distance, runs, pace, heart rate, time in zones and efficiency, by week, or by month when "all" spans more than 53 weeks. Each chart has a hidden table for screen readers.
- **Ranges:** each is that many complete weeks plus the current one; charts start at the first run's week if that is later.
- **Tests:** 868 unit and component tests (axe on both pages, and a check that the server views pass the client chart no function props), 34 end-to-end tests; lint, typecheck, Prettier and build clean.
- **Deferred minors (from the code review):** saved built files grow across deploys until the next sign-in page visit; the first page loaded after install is kept without its scripts until the next full load; no timeout on a very slow connection before falling back to the saved copy; in-app moves that only change the query (Trends ranges) are not kept.

Review outcome (fixed, each with a failing test first): the views passed formatting functions to the client chart, which Next refuses at render time (now named formats); "4 weeks" could never reach 4 complete weeks; rest days ignored a last run older than 8 weeks; charts were padded before the first run; no Import prompt on the default range with no runs; T1 missed the gap since the last run and compared a rounded average; paging had no tie-breaker; the last run's top finding showed its kind by colour only; T3 said "running time" for whole-session time; no Dashboard loading skeleton.

Deferred minor items: the Dashboard streak cannot count past its 8 loaded weeks (about 56 days); run/walk segments for "all" load in sequential chunks of 20 runs (correct, slower with a long history); no signed-in end-to-end test (the suite has no test sign-in).

Left for Phase 7: the weight overlay on the distance chart and the AI summary block.

## Phase 7a: body log and weekly streak (built 2026-12-10)

Phase 7 is split into four pieces, each with its own pull request, in the order the owner agreed: 7a body log and weekly streak, 7b edit/delete/export, 7c privacy zones, 7d AI summary.

Design: `docs/superpowers/specs/2026-12-10-phase-7a-body-log-and-weekly-streak-design.md`. Plan: `docs/superpowers/plans/2026-12-10-phase-7a-body-log-and-weekly-streak.md`. No migration.

What exists now:

- **`/body`:**
  - Details (height, optional sex), saved apart from Settings.
  - Add measurement: date, weight, optional body fat, resting heart rate and note. One entry per date, and the date can't be in the future (profile time zone).
  - Weight chart with a 7-day average, ranges 4 weeks to all, latest weight and change over the range.
  - Entries table with edit in place and confirmed delete.
  - "Use 52 bpm as your resting heart rate?" when the newest logged reading differs from Settings. Accepting it re-checks past runs; "Not now" hides it until a newer reading.
  - It only records and charts: no targets, BMI, calories or diet advice.
- **Settings** links to `/body` ("Body and personal details").
- **Trends:** "Show weight" adds the weekly mean weight as a line on the weekly distance chart, with its own axis. It appears only when there are entries.
- **Import:** "Use these" on the watch card adds the watch weight as today's body entry. It never overwrites one, and a weight outside 30–300 kg is skipped with a message.
- **Dashboard:** the streak is now weeks in a row with a run. The current week keeps it alive until it ends. A flame grows with this week's runs (1 small, 2 medium, 3+ large), and the run count is always in text. The streak counts over all runs, not just the 8 loaded weeks.
- **Tests:** 945 unit and component tests, 34 end-to-end tests; lint, typecheck, Prettier and build clean.

## Phase 7b: delete and export (built 2026-12-10)

Design: `docs/superpowers/specs/2026-12-10-phase-7b-delete-and-export-design.md`. Plan: `docs/superpowers/plans/2026-12-10-phase-7b-delete-and-export.md`. No migration. Editing a run was already built in Phase 3.

What exists now:

- **Delete a run:** "Delete" on the run page asks first. It removes the run, its laps, splits, segments, streams, bests, findings and summary (by cascade) and its original file, then returns to Activities.
- **Settings, Your data:**
  - "Export my data" builds `stride-export-<date>.zip` in the browser, with progress. It holds `activities.csv`, `body.csv`, every table as JSON (`data/`), one stream file per run (`data/streams/`), the original files (`originals/`) and a README. An original that can't be downloaded is listed in the README instead of failing the export.
  - "Delete everything" needs the word DELETE (checked again on the server). It removes every row and every stored file, keeps the sign-in, and signs out. The next sign-in recreates a default profile.
- **Tests:** 993 unit and component tests, 34 end-to-end tests; lint, typecheck, Prettier and build clean.

## Phase 7c: privacy zones (built 2026-12-10)

Design: `docs/superpowers/specs/2026-12-10-phase-7c-privacy-zones-design.md`. Plan: `docs/superpowers/plans/2026-12-10-phase-7c-privacy-zones.md`. No migration: the `privacy_zones` table existed since Phase 1.

What exists now:

- **Settings, Privacy zones:** a list of zones with Delete, and an Add form. Click the map (or type Latitude and Longitude) to place the centre, pick a Radius (m) from 100 to 1000 (default 300) and a Label (default "Home"), then "Save zone". Up to 10 zones.
- **Hiding:** whenever a route is drawn, the parts inside any zone are cut out on the server, so they never reach the browser. This covers the run page map (line, start and finish, km markers, hover points, map bounds), the Activities thumbnails and the Dashboard last-run thumbnail. A route is cut where it crosses the circle, even between two GPS points that are both outside it. Stored data, charts and exports are unchanged.
- **Run page:** with at least one zone, "Show full route" reveals the whole route for that visit (`?reveal=1`), and "Hide private areas" hides it again. A run entirely inside zones says "This route is inside your privacy zones."
- Chart data no longer carries coordinates.
- **Tests:** 1059 unit and component tests, 34 end-to-end tests; lint, typecheck, Prettier and build clean.

## Phase 7d: AI summary (skipped)

The owner chose on 2026-12-12 to skip the AI summary (F13). It is the only feature that would need a paid service (an Anthropic API key with prepaid credit). The `ai_summary_enabled` column and the `ai_summaries` table stay unused.

## Phase 8a: installable app and offline reading (built 2026-12-12)

Design: `docs/superpowers/specs/2026-12-12-phase-8a-installable-app-design.md`. The owner handed every decision to the builder. Phase 8 is split into 8a (installable app and offline), 8b (security headers, backup note, README, launch checklist) and 8c (journey tests with a test sign-in, Lighthouse and accessibility passes). The backup will be a monthly "Export my data" download by hand; there is no automatic backup, because the repository is public.

What exists now:

- **Install:**
  - A web app manifest (`/manifest.webmanifest`): name Stride, standalone, opens on the Dashboard, teal theme.
  - Icons drawn at build time: tab icon, iPhone icon, 192 and 512 icons and a maskable 512 icon, showing an off-white route on teal.
  - iPhone home-screen settings and light and dark theme colours.
  - The manifest, `/sw.js` and the icons can be fetched signed out. They hold nothing personal.
- **Offline (`public/sw.js`):**
  - Pages come from the network first. A good copy is kept, and is served only when the network fails.
  - A page never opened shows "You're offline and this page hasn't been saved yet." with a link to the Dashboard.
  - Built files are kept once.
  - Sign-in, import, the API, saves, server component requests, map tiles and the database always go to the network.
  - The worker registers only in production builds.
- **In-app links:** moving between pages by tapping links is not a full load, so the page tells the worker where it went and the worker keeps that page too. A page opened with "Show full route" is never kept.
- **Banner:** "Offline, showing saved data" across the top of every signed-in page while there is no connection. On Wi-Fi with no internet the phone still says it is online, so with the worker active one small request on load checks that the server can be reached.
- **Privacy:** the login page deletes every saved page. Every way out of the app ends there: sign out, Delete everything, an expired session.
- **Tests:** 1105 unit and component tests (the real service worker in a fake worker scope, the banner with axe), 50 end-to-end tests (install files public and correct; in a real browser the worker takes over and answers offline); lint, typecheck, Prettier and build clean.

## Phase 8b: security headers, backup and README (built 2026-12-12)

Design: `docs/superpowers/specs/2026-12-12-phase-8b-headers-backup-readme-design.md`. The owner handed every decision to the builder.

- **Content-Security-Policy** (`src/lib/security/csp.ts`, set in `src/middleware.ts`):
  - A fresh nonce per page with `'strict-dynamic'`; Next.js and the theme script carry the nonce.
  - The browser may talk only to Stride, the database (https and wss) and the map tiles.
  - No framing, no plugins, `base-uri` and `form-action` limited to Stride.
  - Sent as **report-only** first: the signed-in pages (maps, charts, import worker) can't be reached by the end-to-end tests yet. After a live check of every page with no console reports, change `CSP_HEADER` to `Content-Security-Policy` to enforce it.
  - No `upgrade-insecure-requests`: Vercel's HSTS already forces HTTPS.
- **Fixed headers** (`next.config.ts`): `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `X-Frame-Options: DENY`, a `Permissions-Policy` turning off camera, microphone, location and payment, and `Cross-Origin-Opener-Policy: same-origin`. HSTS comes from Vercel.
- **Backup:** Supabase's free plan keeps no restorable backups, so the routine is a monthly "Export my data", kept off the laptop. Restore means importing the export's original files. Both are written up in the README. The restore is tried once when Phase 8c adds a local test sign-in.
- **README** brought up to date (Dashboard and trends, body log and streak, privacy zones, your data, install and offline, security, backup, MapTiler key). The launch checklist is updated and the AI summary line removed.
- **Tests:** unit tests for the policy, the middleware and the header list; end-to-end tests check every header on the sign-in page and on redirects, that the policy's nonce matches every script, and that there are no policy reports or script errors in light or dark. 1115 unit and component tests, 58 end-to-end tests; lint, typecheck, Prettier and build clean.

**Live check and enforcement (2026-12-12, after PR #17):** every signed-in page was opened on the live site with the policy in report-only mode: Dashboard, Activities, a run page (map and charts, normal and revealed), Edit, Body, Compare, Import, Trends and Settings.

- The only report came from Settings: zod 4 tests `new Function("")` when a schema is built, to pick a faster validator. The test is caught, so nothing broke.
- It is now turned off (`jitless`) in `src/lib/zod.ts`, which every module imports zod through. A test checks that nothing imports `zod` directly.
- The policy is then enforced (`CSP_HEADER = "Content-Security-Policy"`).
- Not reachable in the check: the import worker (it starts only when a file is imported) and the export download. Both use only Stride and the database, which the policy allows.
- The browser pane used for the check refuses to register service workers ("unknown error when fetching the script"). The same build registers it in the end-to-end tests' Chromium, and on the owner's phone.
- One React hydration error (#418) appeared on the pane's very first Dashboard load and did not come back on later loads. Watch for it.

## Phase 8c: journeys, accessibility and Lighthouse (built 2026-12-12)

- **Journeys:** `journeys/journeys.spec.ts` with its own config, `playwright.journeys.config.ts`. It runs against the local Supabase only; the config refuses any other address. It signs in a made-up owner with a real emailed link, read from the local mailbox. It covers J1 (sign in and set heart rates), J2/J3 (import a watch file; the USB folder picker cannot be automated, so J2 uses the same file through "Choose files"), J5, J4, J6, J7 (a privacy zone hides the start of the route, then "Show full route") and J8 (log weight).
- **Restore tried once:** export, Delete everything (which signs out), sign back in, import the export's original file, and get the run back.
- **Accessibility:** axe on 11 signed-in pages: Dashboard, Activities, a run, run edit, Add a run, Import, Trends, Body, Compare, Settings and an unknown address. It found two problems, both fixed. The "Fastest" and "Slowest" split badges failed contrast, so their text is now ink. The short last split's map button said "Show km 6" while showing "0.38", so it now says "Show final 0.38 km on map".
- **CI:** the journeys run in the `db` job, after the database tests, on the same local database.
- **Local config:** the auth redirect list allows `http://localhost:3000/auth/callback`. The local email limit is raised from 2 to 100 an hour. Both apply only to `supabase start`.
- **Empty and error states:** the first sign-in shows the "Welcome to Stride" empty state; a missing run has its own screen; the app's error screen offers a retry. A mistyped address showed Next's bare 404 with no way back. It now has a Stride page with a link to the Dashboard (`src/app/not-found.tsx`).
- **Lighthouse** (local production build, local database, this PC with Docker running):

  | Page      | Device  | Performance | Accessibility | Best practices |
  | --------- | ------- | ----------- | ------------- | -------------- |
  | Dashboard | Phone   | 61          | 100           | 100            |
  | Dashboard | Desktop | 91          | 100           | 100            |
  | Run       | Phone   | 49          | 100           | 100            |
  | Run       | Desktop | 67          | 100           | 100            |

  The run page's cost is MapLibre (a 1.1 MB map library). It already loads after the page shows, but parsing it still blocks a simulated slow phone for about 5 s. On the Dashboard the cost is React itself. Performance stays below the 90 target. Loading the map only when the owner taps it would raise the run page's score, but would change how the page works.

## After launch: dependency updates and lint (2026-12-14)

- **Dependabot:** the minor and patch groups merged. eslint-config-next moved to 16, which ships its own flat config (`eslint.config.mjs` no longer uses `FlatCompat`). eslint 10 was turned down: Next's react, jsx-a11y and import lint plugins do not support it yet, so Dependabot now skips eslint majors.
- **New React hook rules:** eslint-config-next 16 added `react-hooks/refs` and `react-hooks/set-state-in-effect`. They flagged nine places, all now fixed and the rules are errors:
  - Both maps update their callback refs in a layout effect instead of during render.
  - The new-run, measurement and privacy-zone forms reset or refill their inputs during render when a new server result arrives, instead of in an effect. The edit-measurement form still closes from an effect, because closing changes the parent.
  - The resting heart rate card reads its "Not now" choice, and Import reads the online state and folder-picker support, through `useSyncExternalStore`.
  - New tests: the add-measurement form clears after a save but keeps its date, the edit form closes after a save, Import blocks while offline and unblocks when back online, and a newer resting heart rate reading still shows after "Not now" on an older one.
- **Headers:** securityheaders.com gives the live site an A+. `X-Powered-By: Next.js` is no longer sent.

## Launch checklist complete (2026-12-14)

Every item in the launch checklist (`docs/06-implementation-plan.md`) is ticked. The owner restricted the MapTiler key to the production domain, spot-checked five runs against Garmin Connect, and made the first monthly export. Ongoing: a monthly "Export my data", and watching for the React #418 error seen once on the Dashboard.
