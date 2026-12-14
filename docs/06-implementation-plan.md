# 06 Implementation Plan: Stride

Effort is for one developer working with a coding agent; "d" = a focused working day. Total about 25 days, shippable in usable slices (after phase 3 you can already import and view runs).

How to use the prompts: give the coding agent the files named in each prompt (all docs live in the repo under `/docs`), paste the prompt, and review the result against the phase's acceptance checks before moving on.

## Phase 0: Project setup (0.5 d)

- **Goal:** Empty app that deploys, with checks running.
- **Tasks:** Create repo; Next.js 15 + TypeScript + Tailwind + shadcn/ui; ESLint, Prettier; Vitest and Playwright; GitHub Actions (lint, typecheck, test); Vercel project; Supabase projects (local, preview, prod); design tokens from file 04 into Tailwind config; Manrope and Inter via `next/font`; app shell (sidebar and bottom tab bar) with placeholder pages for every route in file 03.
- **Depends on:** none.
- **Acceptance checks:** `npm run build` passes; CI green; deployed preview shows the shell with all five nav items; light and dark themes use the file 04 colours.
- **Agent prompt:**
  > Read `docs/02-technical-requirements.md`, `docs/03-app-flow.md` and `docs/04-design-brief.md`. Set up a Next.js 15 App Router TypeScript project with Tailwind and shadcn/ui, Vitest, Playwright and a GitHub Actions workflow. Implement the colour, type and spacing tokens from the design brief (light and dark) and the app shell: sidebar on desktop, bottom tab bar on phones, with placeholder pages for every route in the app flow. Do not add features yet. Show me `npm run build` and `npm test` passing.

## Phase 1: Data foundation and sign-in (1.5 d), F1, F2

- **Goal:** Only the owner can sign in; settings save; the database exists.
- **Tasks:** Supabase migrations from file 05 (enums, tables, RLS, storage bucket); generated TypeScript types; magic-link sign-in; middleware enforcing session and `OWNER_EMAIL`; `/login` page; `/settings` profile section with heart-rate zones (zone method setting: match-watch default using stored boundaries, or heart-rate reserve) and estimated max heart rate; units and time zone; theme toggle.
- **Depends on:** Phase 0.
- **Acceptance checks:** A non-owner email cannot reach any page; direct database query as another user returns no rows (test); zone table matches hand-calculated example; settings persist across reload.
- **Agent prompt:**
  > Read `docs/05-backend-schema.md`, `docs/01-product-requirements.md` (F1, F2) and `docs/03-app-flow.md` (/login, /settings). Create Supabase migrations from the SQL in file 05 exactly, generate types, and implement magic-link sign-in with middleware that also checks `OWNER_EMAIL`. Build `/login` and the profile, units and time zone parts of `/settings`, including the heart-rate zone table (zone method setting: match-watch default or heart-rate reserve; estimated max HR = 208 − 0.7 × age when blank, labelled "estimated"). Add tests proving a second user cannot read the owner's rows.

## Phase 2: Import pipeline (4 d), F3, F4, F5

- **Goal:** Any Forerunner 55 file or Garmin zip becomes stored activities, without duplicates.
- **Tasks:** Normalised activity type in `lib/activity` (timestamps-based, never assuming 1-second samples); read `split` run/walk segments, `time_in_zone`, `user_profile`, `activity.local_timestamp` and the `<id>_ACTIVITY.fit` file name; offer profile values on the Import page without applying them; FIT reader using `@garmin/fitsdk` in a Web Worker (semicircle conversion, cadence ×2, enhanced fields, optional fields); GPX/TCX readers; recursive zip reader with `fflate`; duplicate detection; splits, best efforts, zone seconds, simplified route computation in `lib/activity`; `POST /api/activities/import`; signed upload of originals; `import_jobs` records; `/import` page with drop zone, multi-file picker, watch-folder picker (File System Access API, remembered handle in IndexedDB), progress, cancel, per-file results, how-to text; `/activities/new` manual form; fixtures from real FIT files, with coordinates shifted so no real location is stored in the repository (the owner's sample file is the first fixture).
- **Depends on:** Phase 1.
- **Acceptance checks:** The owner's real FIT file imports with correct distance, time and cadence (cross-checked against Garmin Connect); re-import creates nothing new; a corrupt file fails alone; a 300-file zip imports with a responsive page; manual run saves and appears in the database; the real Garmin export layout is checked and file 02 section 3 updated if different.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F3, F4, F5), `docs/02-technical-requirements.md` (sections 2 to 4) and `docs/05-backend-schema.md`. Build the import pipeline: a Web Worker that reads FIT (with `@garmin/fitsdk`), GPX, TCX and zips (recursively), normalises each activity (degrees from semicircles, cadence doubled to steps per minute), and posts it to `POST /api/activities/import`, which validates with Zod, de-duplicates by file hash and start time, computes km splits, best efforts, heart-rate zone seconds and a simplified route, and stores everything. Build `/import` and `/activities/new` as specified in `docs/03-app-flow.md`. Write unit tests using FIT fixtures I provide. The first fixture is a Forerunner 55 run/walk file: expect 546 records, session distance about 5.2 km, 6 laps, 10 run segments, 12 walk segments, average cadence about 135 steps per minute, maximum and resting heart rate in the profile data, and weight and height offered but not applied.

## Phase 3: Activity views and map (3 d), F6, F7, F8

- **Goal:** Browse runs and see each one properly.
- **Tasks:** `/activities` list with filters, search and pagination; route thumbnails; `/activities/[id]` headline stats, splits and laps tables, zone bar; charts with LTTB downsampling and shared hover cursor; MapLibre map with start/finish/km markers, pace and heart-rate colouring, chart ↔ map sync, no-GPS and manual states; edit page (`/activities/[id]/edit`) basics.
- **Depends on:** Phase 2.
- **Acceptance checks:** List loads under 2 s with 1,000 seeded activities; a 3-hour run's charts are interactive; map and charts stay in sync on touch; accessibility check (axe) passes on both pages; layouts correct at 360 px.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F6, F7, F8), `docs/03-app-flow.md` (/activities, /activities/[id], /activities/[id]/edit) and `docs/04-design-brief.md`. Build the Activities list and Activity detail pages: stats, splits, laps, zone bar, Recharts charts downsampled to about 600 points with one shared hover cursor, and a MapLibre route map coloured by pace or heart rate with chart-to-map hover sync. Implement all empty, loading, error and no-GPS states and follow the design brief exactly. Seed 1,000 fake activities for a performance check.

## Phase 4: Analysis engine and coaching (4 d), F9

- **Goal:** Each run gets honest, evidence-backed feedback.
- **Tasks:** `lib/analysis` pure module with rule config file; implement rules P1 to P4, H1 to H4, C1, C2, D1, D2, W1, W2 from file 01 section 7, with run/walk activities analysed on running segments only; verdict logic (any Problem → Needs attention; at least two Strengths and no Watch/Problem → Strong run; else Solid; too little data → Not enough data); write `findings` on import; coaching panel UI with three groups and "Not assessed" line; "re-analyse all" job triggered by settings changes; `engine_version`.
- **Depends on:** Phase 3.
- **Acceptance checks:** Unit tests for every rule with a passing, failing and missing-data case; deterministic output on repeated runs; hand-checked examples on the owner's own runs agree with common sense; no finding without evidence numbers; wording reviewed against the voice rules in file 04.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F9 and appendix section 7) and `docs/05-backend-schema.md` (findings). Implement `lib/analysis` as a pure, deterministic TypeScript module with thresholds in one config file. Implement the per-run rules P1–P4, H1–H4, C1, C2, D1, D2, W1, W2 (run/walk activities are judged on running segments only) and the verdict logic, each returning code, kind, title, explanation, evidence and suggestion. Write unit tests per rule (pass, fail, missing data). Wire it into the import route and the activity edit action, and build the coaching panel on the Activity detail page following `docs/04-design-brief.md`.

## Phase 5: Comparison (2 d), F10

- **Goal:** Know whether you are improving.
- **Tasks:** Run/walk-aware comparison (run-segment pace, running share, run-segment heart rate); similar-run and same-route matching; deltas against latest, best and last-5 average; noise threshold (2 percent); E1 to E3 rules; best-efforts display; `/compare` page with overlay chart; comparison panel on Activity detail.
- **Depends on:** Phase 4.
- **Acceptance checks:** Matching rules behave as in F10 on seeded data (distance ±15 percent, route start within 200 m and ±10 percent); shows the "not enough similar runs" state; change under 2 percent is described as normal variation.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F10 and rules E1–E3) and `docs/03-app-flow.md` (/compare, Activity detail comparison panel). Implement similar-run and same-route matching, delta calculations against the latest, best and last-five-average similar runs, personal best detection, and the E1–E3 rules inside `lib/analysis`. Build the comparison panel and the `/compare` page with the split overlay chart. Add tests with seeded data.

## Phase 6: Dashboard and trends (3 d), F11, F12

- **Goal:** The big picture.
- **Tasks:** `weekly_stats` view usage; Dashboard cards and 8-week bars; Trends page with range selector and charts; period rules T1 to T5; "What's working" and "What to change" panels; under-4-weeks state; period findings cache.
- **Depends on:** Phase 5.
- **Acceptance checks:** Numbers match a hand calculation from the database; Dashboard under 2 s with 1,000 activities; each period rule has tests for each outcome.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F11, F12 and rules T1–T5), `docs/03-app-flow.md` (/ and /trends) and `docs/05-backend-schema.md` (weekly_stats, findings). Build the Dashboard and Trends pages and implement the period rules in `lib/analysis`, caching period findings. Include empty and under-4-weeks states. Add tests.

## Phase 7: AI summary, privacy zones, body log, data controls (4 d), F13, F14, F15, F19

- **Goal:** Readable coaching, privacy, body tracking and ownership of data.
- **Tasks:** `/body` page (details, measurement form, weight chart with 7-day average, entries table, resting heart rate suggestion into Settings), "observed" maximum heart rate suggestion in Settings, weight overlay on the Trends chart; `POST /api/ai/summary` (server only, rate limited, input contains only stats and findings, hash-based caching, 120 to 250 words, prompt forbidding invented numbers and medical advice); AI block UI and Settings toggle; privacy zones UI (click map to add) and route clipping on map and thumbnails with owner reveal toggle; edit, delete, "Export my data" zip and "Delete everything" flow.
- **Depends on:** Phases 4 and 6.
- **Acceptance checks:** One body entry per date enforced; weight chart and 7-day average match a hand calculation; export and delete-everything include body entries; request payload inspected: no coordinates, name or email; cached summary reused; clipped route never draws points inside any zone (test); delete removes database rows and stored files (test); export zip opens and contains CSV, JSON and originals.
- **Agent prompt:**
  > Read `docs/01-product-requirements.md` (F13, F14, F15, F19), `docs/02-technical-requirements.md` (sections 5, 6), `docs/03-app-flow.md` (/body) and `docs/05-backend-schema.md`. Build the `/body` page and the `body_measurements` flows exactly as specified (tracking and charting only: no targets or diet advice anywhere). Implement the server-only AI summary route using the Anthropic API with model `claude-haiku-5-5`, sending only aggregated stats and findings, with caching by input hash and a rate limit. Implement privacy zones with route clipping, edit and delete of activities, the data export zip and the delete-everything flow. Add tests proving no location data reaches the AI route and that clipped routes contain no points inside a zone.

## Phase 8: Installable app, polish, testing, launch (2 d), F18

- **Goal:** Ready for daily use.
- **Tasks:** Web app manifest, icons, service worker with offline read of previously viewed pages and offline banner; Lighthouse and axe passes; Playwright end-to-end tests for journeys J1 to J7; empty/error state review; security headers; disable Supabase public sign-ups; production environment variables; backup job; README for running the project.
- **Depends on:** All earlier phases.
- **Acceptance checks:** Lighthouse performance, accessibility, best practices at least 90 on Dashboard and Activity detail; all journeys pass end to end; app installs on the owner's phone; launch checklist below complete.
- **Agent prompt:**
  > Read all docs in `/docs`. Add the web app manifest, icons and offline support from F18, security headers from `docs/02-technical-requirements.md` section 5, Playwright tests for journeys J1–J7 in `docs/03-app-flow.md`, and fix any Lighthouse or axe issues. Produce a launch checklist run-through with results.

## Backlog (not scheduled): F16, F17

- **F16 Race goal mode:** needs goal fields on `profiles`, new rules relating pace to target, Dashboard card. About 3 d.
- **F17 Automatic Garmin sync:** blocked on a decision: apply to Garmin's official developer program (needs approval) versus an unofficial library (fragile, may breach terms). Not recommended until the manual flow proves insufficient.

## Dependencies between phases

0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Phases 6 and 7 could run in parallel after 5 with two people.

## Risks

| Risk                                                         | Effect                         | Mitigation                                                                                                                       |
| ------------------------------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| Garmin export layout or watch folder differs from assumption | Importer misses files          | Phase 2 checks against real exports; recursive scan                                                                              |
| Wrist heart-rate "cadence lock" or noisy data                | Misleading heart-rate findings | Rule D1 downgrades heart-rate findings                                                                                           |
| Elevation inaccurate (no barometer assumed)                  | Wrong ascent                   | Label approximate; rules avoid depending on it                                                                                   |
| Rules feel wrong or too harsh                                | Owner stops trusting feedback  | Thresholds in one config; evidence on every finding; tune after two weeks of use                                                 |
| Free-tier changes (Supabase, MapTiler, Vercel)               | Cost or limits                 | Low usage; app portable (standard Postgres, MapLibre)                                                                            |
| Large bulk imports slow the browser                          | Frozen page                    | Web Worker, concurrency 1, cancel                                                                                                |
| AI wording invents numbers                                   | Loss of trust                  | Prompt restricts to supplied numbers; post-check that every number in the output appears in the input, else show rules text only |

## Testing plan

- **Unit (Vitest):** parsers (fixtures), splits, best efforts, zones, every analysis rule, matching logic, route clipping.
- **Integration:** import route with real database (local Supabase), row-level security tests, delete cascade.
- **End to end (Playwright):** journeys J1 to J7 in file 03.
- **Manual:** compare numbers with Garmin Connect for five of the owner's runs (distance, time, average heart rate, cadence); check on iPhone and Android phones.
- **Accessibility:** axe in CI; manual keyboard pass.

## Launch checklist

- [x] Supabase public sign-ups disabled; only `OWNER_EMAIL` can sign in (2026-11-07)
- [x] Row-level security test passing in CI (`db` job)
- [x] Environment variables set in Vercel (none secret in `NEXT_PUBLIC_`)
- [x] MapTiler key restricted to the production domain (2026-12-14)
- [x] Security headers present (checked with an online scanner): A+ on securityheaders.com, 2026-12-14
- [x] Content-Security-Policy switched from report-only to enforced after a clean live check of every page (2026-12-12)
- [x] Backup routine written: monthly "Export my data", kept off the laptop (README, Phase 8b). Supabase's free plan keeps no restorable backups, so there is no backup job.
- [x] A restore has been tried once (import the export's original files into a non-production database). Done by the restore journey on the local database, and run in CI.
- [x] Real history imported; spot-check five runs against Garmin Connect (2026-12-14)
- [x] Privacy zone set for home (2026-12-12)
- [x] App installed on phone; offline banner tested (2026-12-12)
- AI summary: not built (Phase 7d skipped 2026-12-12)
