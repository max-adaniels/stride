# Phase 4: Analysis Engine and Coaching Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every run gets stored, evidence-backed findings and a verdict, shown in a coaching panel on the run page.

**Architecture:** A pure, deterministic engine in `src/lib/analysis/` turns one run (row, segments, splits, stream, owner's zones) into `{ verdict, findings, notAssessed, hrZoneSeconds }`. A server helper loads the run with the admin client after an owner check and saves the result through a new service-role-only database function `save_analysis`, called on import, on Edit save, on manual-run create, from a per-run "Check this run" route and from a batched "Re-check all runs" route. The run page reads stored findings.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Supabase (Postgres, RLS), Vitest, Playwright, axe.

**Spec:** `docs/superpowers/specs/2026-12-07-phase-4-analysis-and-coaching-design.md` (decisions 1–13). Rule catalogue: `docs/01-product-requirements.md` section 7, "Per-run rules (F9)". Voice rules: `docs/04-design-brief.md` section 1.

## Global Constraints

- The engine is pure: no I/O, no `Date.now()`, no randomness. Same input gives deep-equal output, findings in the same order.
- All thresholds and `ENGINE_VERSION = "4.0.0"` live in `src/lib/analysis/config.ts`; rule files import them, never hard-code numbers.
- Every finding has non-empty `evidence` (numbers that triggered it). No medical claims; anything about pain or injury only advises seeing a professional.
- Run/walk runs (`is_run_walk = true`) judge P1–P4, H1, C1, C2 on running stretches only: segments with `kind = "run"` and `duration_s >= 30`.
- Runs without `run_type` skip H2, H3, H4 and add not-assessed `{ area: "effort", reason: "no run type set" }`. W2 treats no type as "not tempo/intervals/race".
- Running sports are `running`, `trail_running`, `treadmill`. Other sports get only D1 and D2.
- Not enough data: fewer than 2 assessed rules (D1, D2 never count), or `distance_m < 1000`, or `moving_s < 600`. Findings that fired are still saved.
- Verdict: any `problem` → `needs_attention`; ≥ 2 `strength` and no `watch`/`problem` → `strong`; else `solid`. `ok` and `info` count toward neither.
- D1 firing downgrades H1, H2, W2 `problem` to `watch` and appends "Heart-rate data looked doubtful on this run." to their explanation.
- Zones always come from the profile (`zonesForProfile`); analysis recomputes and saves `hr_zone_seconds`.
- Writes to `findings` and the analysis columns go only through `save_analysis`, called with the admin client after the caller verified the session and `OWNER_EMAIL`, filtering by the verified user id.
- Web Worker fetches (if any): build URLs with `new URL(path, self.location.origin)` (project CLAUDE.md).
- Before each push: `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run audit`.

## Review Focus

1. **Analysis fails after a successful import or Edit save** (bad stream, database hiccup): the import still reports "imported" and Edit still redirects; the run page shows "Not checked yet" with "Check this run", never a 500. Tests in Tasks 7 and 8.
2. **A run imported before Phase 4** (no findings, `verdict` null, `engine_version` null): the panel shows "Not checked yet" and a working "Check this run" button; the list shows no badge. Test in Task 9.
3. **Heart-rate settings changed while some runs are stale**: Settings shows how many runs were checked with older rules or settings, and re-check processes all of them in batches without timing out; a failed run is counted and skipped, not retried forever. Tests in Task 8.
4. **Run/walk run with almost no running** (one 25 s run stretch, or none): pacing rules are skipped as not assessable, no division by zero, W1 still reports the pattern. Tests in Tasks 3 and 5.
5. **Stream with gaps and nulls** (auto-pause gaps over 60 s, null HR or cadence samples, zero speed): no `NaN` or `Infinity` in evidence; samples with null values are skipped. A test in Task 6 asserts every evidence value is a finite number or a non-empty string.

---

## File structure

```
supabase/migrations/20261207000001_analysis.sql   finding_kind 'info', activities.not_assessed, save_analysis()
supabase/tests/save_analysis.test.sql             DB test, runs in CI `db` job
src/lib/supabase/database.types.ts                regenerated
src/lib/analysis/config.ts                        thresholds, ENGINE_VERSION, priorities
src/lib/analysis/types.ts                         AnalysisInput, Finding, NotAssessed, AnalysisResult, RuleOutcome
src/lib/analysis/context.ts                       buildContext(): running stretches, halves, running samples
src/lib/analysis/rules/pacing.ts                  P1–P4
src/lib/analysis/rules/heart-rate.ts              H1–H4
src/lib/analysis/rules/cadence.ts                 C1, C2
src/lib/analysis/rules/data-quality.ts            D1, D2
src/lib/analysis/rules/run-walk.ts                W1, W2
src/lib/analysis/verdict.ts                       verdictFor(), applyD1Downgrade()
src/lib/analysis/analyse.ts                       analyseActivity(): runs rules, orders, verdict
src/lib/analysis/server.ts                        analyseAndSave(), loadAnalysisInput()
src/lib/analysis/recheck.ts                       recheckBatch()
src/lib/auth/require-owner.ts                     + getOwnerUserId() for server actions
src/lib/activity/derive.ts                        zones from profile only (decision 8)
src/app/api/activities/[id]/analyse/route.ts      POST: check one run
src/app/api/analysis/recheck/route.ts             POST: re-check a batch
src/app/api/activities/import/route.ts            call analyseAndSave after import
src/app/(app)/activities/[id]/edit/actions.ts     call analyseAndSave after save
src/app/(app)/activities/new/actions.ts           call analyseAndSave after create
src/app/(app)/settings/*                          stale count, "Re-check all runs", auto re-check after HR changes
src/app/(app)/activities/[id]/coaching-panel.tsx  panel (server component)
src/app/(app)/activities/[id]/check-run-button.tsx client button
src/app/(app)/activities/[id]/page.tsx            two-column layout, panel
src/lib/activities/detail.ts                      load findings
scripts/analyse-fit.ts                            local check on a real file (never commit real files)
```

---

### Task 1: Database: `info` kind, `not_assessed`, `save_analysis`

**Files:**

- Create: `supabase/migrations/20261207000001_analysis.sql`, `supabase/tests/save_analysis.test.sql`
- Modify: `src/lib/supabase/database.types.ts` (regenerate), `docs/05-backend-schema.md` (record the changes)

**Interfaces:**

- Produces: enum value `finding_kind 'info'`; column `activities.not_assessed jsonb` (nullable); function
  `public.save_analysis(p_user uuid, p_activity uuid, p_verdict verdict, p_engine_version text, p_not_assessed jsonb, p_hr_zone_seconds integer[], p_findings jsonb) returns boolean` — `true` when the run exists for `p_user`, `false` otherwise. `p_findings` is an array of `{rule_code, kind, title, explanation, suggestion, evidence, priority}`.

- [ ] **Step 1: Write the DB test** in `supabase/tests/save_analysis.test.sql`, same style as `import_activity.test.sql` (a `DO` block that raises on failure, inside a rolled-back transaction). Assert:
  - saving two findings for the owner's run stores 2 rows, sets `verdict`, `engine_version`, `not_assessed`, `hr_zone_seconds`, and `analysed_at` not null; returns `true`;
  - saving again with one finding leaves exactly 1 row (old ones replaced);
  - another user's id returns `false` and changes nothing;
  - `anon` and `authenticated` roles cannot execute the function (`has_function_privilege` is false);
  - a finding with kind `info` is accepted.
- [ ] **Step 2: Run it and see it fail:** `supabase start` then `supabase test db`. Expected: fails, function does not exist. (Without Docker locally, rely on CI's `db` job and say so.)
- [ ] **Step 3: Write the migration.** `alter type finding_kind add value if not exists 'info';` in its own statement before use; `alter table activities add column not_assessed jsonb;`; `save_analysis` as `language plpgsql security definer set search_path = ''`, fully qualified names, one transaction: check ownership, delete the run's findings, insert the new ones (with `user_id`, `activity_id`, `engine_version`), update the run's `verdict`, `engine_version`, `not_assessed`, `hr_zone_seconds`, `analysed_at = now()`. `revoke all on function ... from public, anon, authenticated; grant execute ... to service_role;` (same as `import_activity`).
- [ ] **Step 4: Run the DB test again.** Expected: passes.
- [ ] **Step 5: Regenerate types** (Supabase MCP `generate_typescript_types` or `supabase gen types typescript --local`), then `npm run typecheck`. Expected: exit 0.
- [ ] **Step 6: Owner applies the migration to production.** The Supabase connection in this session is read-only, so give the owner the migration file to run in the Supabase SQL editor; verify afterwards with a read-only query that `not_assessed` exists and `save_analysis` is listed. Do not deploy code that calls `save_analysis` before this.
- [ ] **Step 7: Commit** `feat(db): finding info kind, not_assessed and save_analysis`.

### Task 2: Engine types, config, context and verdict

**Files:**

- Create: `src/lib/analysis/{types,config,context,verdict}.ts` and tests `context.test.ts`, `verdict.test.ts`

**Interfaces:**

- Produces (`types.ts`):

```ts
export type FindingKind = "strength" | "ok" | "watch" | "problem" | "info";
export type Verdict = "strong" | "solid" | "needs_attention" | "not_enough_data";
export type RuleCode =
  "P1" | "P2" | "P3" | "P4" | "H1" | "H2" | "H3" | "H4" | "C1" | "C2" | "D1" | "D2" | "W1" | "W2";
export type Evidence = Record<string, number | string>;
export type Finding = {
  code: RuleCode;
  kind: FindingKind;
  title: string;
  explanation: string;
  evidence: Evidence;
  suggestion: string | null;
  priority: number;
};
export type NotAssessedArea = "pacing" | "heart rate" | "effort" | "cadence" | "GPS";
export type NotAssessed = { area: NotAssessedArea; reason: string };
export type AnalysisSegment = {
  kind: "run" | "walk" | "stand" | "other";
  startOffsetS: number;
  durationS: number;
  distanceM: number;
  avgHr: number | null;
  avgCadenceSpm: number | null;
};
export type AnalysisSplit = {
  distanceM: number;
  durationS: number;
  paceSPerKm: number;
  elevationChangeM: number | null;
};
export type AnalysisInput = {
  sport: string;
  runType: RunType | null;
  source: "fit" | "gpx" | "tcx" | "manual";
  distanceM: number;
  movingS: number;
  isRunWalk: boolean;
  hasGps: boolean;
  segments: AnalysisSegment[];
  splits: AnalysisSplit[];
  stream: Stream | null;
  zones: Zone[] | null;
  maxHr: number | null;
};
export type RuleOutcome = { assessed: boolean; findings: Finding[]; notAssessed: NotAssessed[] };
export type AnalysisResult = {
  verdict: Verdict;
  findings: Finding[];
  notAssessed: NotAssessed[];
  hrZoneSeconds: number[] | null;
  engineVersion: string;
};
```

(`RunType` from `src/lib/activities/filters.ts`, `Stream` from `src/lib/activity/types.ts`, `Zone` from `src/lib/hr-zones.ts`.)

- Produces (`context.ts`): `buildContext(input: AnalysisInput): AnalysisContext` with
  `runningStretches: AnalysisSegment[]` (run segments ≥ `MIN_STRETCH_S`, in time order), `isRunning: boolean` (running sport), `runningSampleMask: boolean[] | null` (per stream sample: inside a running stretch for run/walk runs; all `true` otherwise), `halves: { firstPaceSPerKm: number; secondPaceSPerKm: number } | null`, `drift: number | null` (fractional drop in efficiency, speed per bpm, second half vs first, after the first 600 s, running samples only; `null` if moving time under 2400 s or no heart rate).
- Produces (`verdict.ts`): `verdictFor(findings: Finding[], assessedCount: number, input: AnalysisInput): Verdict`; `applyD1Downgrade(findings: Finding[]): Finding[]`.
- Produces (`config.ts`): `ENGINE_VERSION = "4.0.0"`, `MIN_STRETCH_S = 30`, `RUNNING_SPORTS = ["running", "trail_running", "treadmill"]`, `MIN_DISTANCE_M = 1000`, `MIN_MOVING_S = 600`, `MIN_ASSESSED = 2`, and one exported object per rule with the catalogue's numbers (values listed in Tasks 3–5).

- [ ] **Step 1: Write failing tests.**
  - `context.test.ts`: "running stretches drop run segments under 30 s and walk segments"; "halves on run/walk apportion the stretch crossing the midpoint by distance" — stretches 1000 m/300 s, 1000 m/360 s, 1000 m/420 s: first half (1500 m) = 300 + 180 = 480 s → `firstPaceSPerKm` 320; second half = 180 + 420 = 600 s → 400; "halves on a continuous run use the stream time at half distance"; "halves are null with fewer than 2 running stretches"; "drift: a 50-minute stream at constant speed whose heart rate rises from 150 to 165 bpm after minute 10 gives drift close to 0.09"; "drift is null for a 39-minute run or a stream without heart rate".
  - `verdict.test.ts`: one test per branch (problem → needs_attention; 2 strengths + ok + info → strong; 2 strengths + watch → solid; 1 strength → solid; assessedCount 1 → not_enough_data; distance 900 → not_enough_data even with a problem; moving 590 s → not_enough_data); "D1 downgrade turns H1/H2/W2 problem into watch and appends the doubtful-data sentence, leaves P2 problem alone".
- [ ] **Step 2: Run** `npx vitest run src/lib/analysis` — Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** the four files. Midpoint method (decision 1): apportion by distance, time pro rata; say so in a comment.
- [ ] **Step 4: Run** the tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat(analysis): types, config, context and verdict`.

### Task 3: Pacing rules P1–P4

**Files:** Create `src/lib/analysis/rules/pacing.ts`, `pacing.test.ts`

**Interfaces:**

- Consumes: `AnalysisContext`, `AnalysisInput`, config.
- Produces: `pacingRules(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome[]` (one outcome per rule, in order P1, P2, P3, P4).

Config values: P1 `cvMax` 0.03 (km splits) and `cvMaxStretches` 0.05, `minStretches` 4, `largeAscentM` 20 per km split; P2 `minDistanceM` 3000, `watchFrom` 0.05, `problemOver` 0.08; P3 `fasterBy` 0.02, `maxDrift` 0.05; P4 `fasterBy` 0.08, first 10 percent of distance.

- [ ] **Step 1: Write failing tests** (pass, fail and missing-data case for each):
  - P1 km: splits 6:00, 6:05, 6:02, 6:01, 6:03, 6:30 (first and last excluded) → `strength`, evidence includes `cvPercent`; splits varying 10 percent → no finding, assessed; a split with `elevationChangeM: 25` is excluded; distance 2.5 km → not assessed, no not-assessed entry (it is a threshold, not missing data).
  - P1 run/walk: 4 stretches at 360, 365, 362, 361 s/km → `strength`; 3 stretches → not assessed.
  - P2: first half 360 s/km, second 385 (+6.9 percent) → `watch`; second 400 (+11 percent) → `problem` with suggestion "start 10 to 15 seconds per km slower"; +3 percent → assessed, no finding; distance 2.9 km → not assessed. Run/walk evidence uses keys `firstHalfPace`, `secondHalfPace`, `changePercent`.
  - P3: second half 2.5 percent faster with drift 0.03 → `strength`; faster but drift 0.06 → no finding; faster with no heart rate → `strength` (decision 1).
  - P4: first 10 percent 9 percent faster than average and P2 fired → `watch`; same start without P2 → no finding.
  - Run/walk with one 25 s run stretch → P1–P4 all `assessed: false`, no throw.
- [ ] **Step 2: Run** `npx vitest run src/lib/analysis/rules/pacing.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `pacingRules`. P3 reads `ctx.drift` (tests build contexts with a chosen `drift`).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(analysis): pacing rules on km splits and running stretches`.

### Task 4: Heart-rate rules H1–H4 and zone seconds

**Files:** Create `src/lib/analysis/rules/heart-rate.ts`, `heart-rate.test.ts`

**Interfaces:**

- Consumes: `computeZoneSeconds(stream, zones)` from `src/lib/activity/zone-seconds.ts`.
- Produces: `heartRateRules(input, ctx, zoneSeconds: number[] | null): RuleOutcome[]` (H1, H2, H3, H4). H1 reads `ctx.drift` from Task 2.

Config: H1 `minMovingS` 2400, `skipFirstS` 600, `strengthUnder` 0.03, `watchFrom` 0.05, `problemOver` 0.08; H2 types `easy|recovery|long`, `watchOver` 0.30 of time in Z3+, `problemOver` 0.50; H3 types `tempo|intervals|race`, `watchUnder` 0.20 in Z4+Z5; H4 type `easy`, `strengthFrom` 0.80 in Z1+Z2.

- [ ] **Step 1: Write failing tests:**
  - H1: drift 0.02 → `strength`; 0.06 → `watch`; 0.10 → `problem` with the catalogue's suggestion; moving 30 min → not assessed (threshold); no HR → not assessed with `{ area: "heart rate", reason: "not recorded" }`.
  - H2: easy run, zone seconds `[600, 600, 900, 300, 0]` (50 percent in Z3+) → `watch`; `[300, 300, 900, 900, 0]` (75 percent) → `problem`; tempo run → not assessed (not its type); no run type → not assessed with `{ area: "effort", reason: "no run type set" }`.
  - H3: tempo with 10 percent in Z4+Z5 → `watch`; 40 percent → no finding.
  - H4: easy with 85 percent in Z1+Z2 → `strength`.
  - Not-assessed entries are de-duplicated by area across H2–H4 (one "effort" entry).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Zone seconds are passed in (computed once in `analyse.ts` from the profile zones).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(analysis): heart-rate rules`.

### Task 5: Cadence, data-quality and run/walk rules

**Files:** Create `src/lib/analysis/rules/{cadence,data-quality,run-walk}.ts` and tests

**Interfaces:**

- Produces: `cadenceRules(input, ctx): RuleOutcome[]` (C1, C2); `dataQualityRules(input, ctx): RuleOutcome[]` (D1, D2; always `assessed: false` so they never count); `runWalkRules(input, ctx): RuleOutcome[]` (W1, W2).

Config: C1 `fastPaceSPerKm` 390, `watchUnder` 160, `okFrom` 170; C2 `dropOver` 0.05 (final third vs first two thirds); D1 `lockWithinBpm` 5, `lockMinS` 300, `jumpBpm` 30, `jumpMinCount` 3; D2 `gapShareOver` 0.05; W2 `watchFrom` 0.85, `problemFrom` 0.92 of max HR, excluded types `tempo|intervals|race`.

- [ ] **Step 1: Write failing tests:**
  - C1: running pace 6:00 /km, cadence 155 → `watch`; 172 → `ok`; 165 → assessed, no finding; pace 8:00 → `info` showing the cadence (history comparison is Phase 5); cadence missing → not assessed `{ area: "cadence", reason: "not recorded" }`. Run/walk uses running stretches' time-weighted cadence and pace.
  - C2: final-third cadence 6 percent below → `watch`; 3 percent → no finding.
  - D1: HR within 5 bpm of cadence for 6 min → `info`; 4 jumps over 30 bpm in 1 s → `info`; clean data → nothing.
  - D2: has GPS, 8 percent of time with null lat → `info`; `hasGps: false` → nothing and no not-assessed entry.
  - W1: run/walk, 10 run and 12 walk segments → `info` with evidence `runSegments`, `walkSegments`, `avgRunPace`, `avgWalkPace`, `runningSharePercent`; not run/walk → not assessed, no entry.
  - W2: running-stretch HR 172, max 200 (86 percent) → `watch`; 185 (92.5 percent) → `problem`; run type `tempo` → no finding; no max HR → not assessed.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the three files.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(analysis): cadence, data-quality and run/walk rules`.

### Task 6: `analyseActivity` and the local check script

**Files:** Create `src/lib/analysis/analyse.ts`, `analyse.test.ts`, `scripts/analyse-fit.ts`

**Interfaces:**

- Produces: `analyseActivity(input: AnalysisInput): AnalysisResult`.

- [ ] **Step 1: Write failing tests:**
  - "is deterministic": run twice on the synthetic fixture (`buildFitFile()` → `parseFit` → `deriveActivity`, turned into `AnalysisInput`) → `toEqual`.
  - "orders findings by priority then code".
  - "every finding has non-empty evidence, and every evidence value is a finite number or non-empty string" (Review Focus 5), over the fixture plus a stream with nulls and a 90 s gap.
  - "non-running sport gets only D1/D2 and verdict not_enough_data".
  - "manual run without stream → not_enough_data, findings empty, notAssessed lists heart rate, cadence, pacing as not recorded".
  - "D1 firing downgrades a W2 problem to watch".
  - "hrZoneSeconds is recomputed from input.zones".
  - "not-assessed entries are unique by area".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `analyseActivity`: compute zone seconds, build context, run all rule groups, collect findings, apply D1 downgrade, count assessed (excluding D1, D2), verdict, sort, de-duplicate not-assessed.
- [ ] **Step 4: Implement** `scripts/analyse-fit.ts` (usage `npx tsx scripts/analyse-fit.ts path.fit [--max-hr 190] [--run-type easy]`), printing verdict, findings and not-assessed. Header comment: real files hold location and health data, never commit them.
- [ ] **Step 5: Run** the tests (PASS), then `npx tsx scripts/analyse-fit.ts` on the owner's real run file. Expected: W2 `watch`, C1 `ok`, W1 `info`, "effort (no run type set)" not assessed; show the owner the output for a common-sense check.
- [ ] **Step 6: Commit** `feat(analysis): analyseActivity and local check script` (script only, no `.fit`).

### Task 7: Saving: owner helper, `analyseAndSave`, zone source, hooks

**Files:**

- Create: `src/lib/analysis/server.ts`, `server.test.ts`, `src/app/api/activities/[id]/analyse/route.ts`, `route.test.ts`
- Modify: `src/lib/auth/require-owner.ts` (+ test), `src/lib/activity/derive.ts` (+ test), `src/app/api/activities/import/route.ts` (+ test), `src/app/(app)/activities/[id]/edit/actions.ts` (+ test), `src/app/(app)/activities/new/actions.ts` (+ test)

**Interfaces:**

- Produces: `getOwnerUserId(): Promise<string | null>` (session user id if email equals `OWNER_EMAIL`, else `null`); `loadAnalysisInput(admin, userId: string, activityId: string): Promise<AnalysisInput | null>`; `analyseAndSave(admin, userId: string, activityId: string): Promise<{ ok: true; verdict: Verdict } | { ok: false }>` (never throws); `POST /api/activities/[id]/analyse` → `200 { verdict }`, `401/403` via `requireOwner`, `404` for a bad or foreign id, `500 { error }` if saving failed.

- [ ] **Step 1: Write failing tests** (mock the Supabase clients as the existing route tests do):
  - `getOwnerUserId` returns `null` without a session, `null` for a non-owner, the id for the owner, `null` when `OWNER_EMAIL` is unset.
  - `analyseAndSave` loads with `.eq("user_id", userId)` on every query, calls `rpc("save_analysis", …)` with findings mapped to `{rule_code, kind, title, explanation, suggestion, evidence, priority}`; returns `{ ok: false }` (no throw) when a query errors or the RPC returns `false`.
  - `deriveActivity` now uses profile zones even when `watchZoneBounds` is present (update the existing derive test).
  - Import route: after `import_activity` returns an id, `analyseAndSave` is called; if it returns `{ ok: false }` the response is still `{ status: "imported" }` (Review Focus 1).
  - Edit action: after a successful update, for the owner, `analyseAndSave` is called before `redirect`; a failed analysis still redirects.
  - Manual create: same as Edit.
  - Analyse route: 401, 403, 404, 200 and 500 cases.
- [ ] **Step 2: Run** the touched test files — Expected: FAIL.
- [ ] **Step 3: Implement.** `loadAnalysisInput` reads the activity, segments, splits, stream and profile via the admin client, maps to `AnalysisInput`, zones via `zonesForProfile(profile)`, max HR via `resolveMaxHr`. Edit and manual-create actions call `getOwnerUserId()` and use `createSupabaseAdminClient()` only when it returns an id (closes the Phase 1 deferred item for these actions).
- [ ] **Step 4: Run** all unit tests: `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(analysis): save analysis on import, edit and manual create`.

### Task 8: Re-check all runs

**Files:**

- Create: `src/lib/analysis/recheck.ts`, `recheck.test.ts`, `src/app/api/analysis/recheck/route.ts`, `route.test.ts`, `src/app/(app)/settings/recheck-runs.tsx`, `recheck-runs.test.tsx`
- Modify: `src/app/(app)/settings/actions.ts`, `settings-form.tsx`, `page.tsx` (+ tests)

**Interfaces:**

- Produces: `recheckBatch(admin, userId: string, afterId: string | null, limit = 20): Promise<{ processed: number; failed: number; nextAfterId: string | null }>` (runs ordered by `id`, `nextAfterId` null when done); `POST /api/analysis/recheck` body `{ afterId: string | null }` → that object; `countStale(supabase, userId): Promise<number>` (runs whose `engine_version` is not `ENGINE_VERSION`, or `analysed_at` is null or older than the profile's `updated_at`); `saveProfile` state gains `recheck: boolean` (true when max HR, resting HR, zone method or zone bounds changed).

- [ ] **Step 1: Write failing tests:**
  - `recheckBatch` with 45 runs and limit 20 returns `nextAfterId` twice, then `null`; a run whose `analyseAndSave` fails is counted in `failed` and the batch continues.
  - Route: owner-only (401/403), validates body with Zod (`afterId` uuid or null → 400 otherwise).
  - `countStale` counts old-version, never-analysed and older-than-settings runs.
  - Settings page shows "3 runs were checked with older rules or settings" and a "Re-check all runs" button; with 0 stale it shows "All runs are up to date" and the button still works.
  - `RecheckRuns` calls the route until `nextAfterId` is null, shows "Checked 40 of 45", ends with "Done. 45 runs checked." or "Done. 44 runs checked, 1 could not be checked."; the button is disabled while running.
  - `saveProfile` returns `recheck: true` only when heart-rate fields changed; the form then starts `RecheckRuns` automatically.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Progress text in an `aria-live="polite"` region.
- [ ] **Step 4: Run** `npm test` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(analysis): re-check all runs from settings`.

### Task 9: Coaching panel on the run page

**Files:**

- Create: `src/app/(app)/activities/[id]/coaching-panel.tsx`, `coaching-panel.test.tsx`, `check-run-button.tsx`, `check-run-button.test.tsx`
- Modify: `src/lib/activities/detail.ts` (load findings), `src/app/(app)/activities/[id]/page.tsx` (+ `page.test.tsx`), `e2e/` activity detail spec and its axe check

**Interfaces:**

- Consumes: stored `findings` rows, `activities.verdict`, `not_assessed`, `analysed_at`; `VerdictBadge` from `src/components/verdict-badge.tsx`.
- Produces: `ActivityDetail.findings: FindingRow[]` ordered by `priority`, `rule_code`; `<CoachingPanel activityId verdict findings notAssessed analysed />`.

- [ ] **Step 1: Write failing tests:**
  - Groups: problem and watch under heading "What to improve" (problem first), strength under "What went well", ok and info under "Worth knowing"; empty groups are not rendered.
  - Each finding shows title, explanation, evidence (formatted with `src/lib/format.ts`: paces as `m:ss /km`, HR as `bpm`, percentages with `%`) and suggestion; kind is given in text for screen readers, not only by icon or colour.
  - "Not assessed: effort (no run type set) · Edit" with a link to `/activities/[id]/edit`; several areas joined with commas.
  - No analysis (`analysed_at` null): "Not checked yet" and a "Check this run" button (Review Focus 2); the button POSTs to `/api/activities/[id]/analyse`, shows "Checking…", then refreshes the route; on failure shows "Could not check this run. Try again.".
  - Page layout: on `lg` screens map and charts take 8 columns and the panel 4 (sticky); on phones the panel comes after the map (design brief section 7).
  - e2e: the detail page with seeded findings shows the verdict and groups; axe reports no violations.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** Wording follows the voice rules; no medical claims.
- [ ] **Step 4: Run** `npm test` and `npm run test:e2e` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(activity): coaching panel`.

### Task 10: Verify, review, document

**Files:** Modify `docs/completion.md`, `README.md` (if it lists features)

- [ ] **Step 1: Full checks:** `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run audit`. Expected: all exit 0; quote the summary lines.
- [ ] **Step 2: Code review** of the whole branch (`/code-review`), fix real findings test-first.
- [ ] **Step 3: Wording review:** list every title, explanation and suggestion for the owner to read against the voice rules before deploy.
- [ ] **Step 4: Ask the owner before committing and pushing.** After deploy and after the migration is applied (Task 1 Step 6), the owner opens their run, presses "Check this run", and compares with the script output from Task 6.
- [ ] **Step 5: Update `docs/completion.md`** with Phase 4 status, rulings (decisions 1–13) and deferred items, and commit `docs: Phase 4 status`.
