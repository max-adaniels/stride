# Phase 5: Comparison with Earlier Runs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tell the owner after each run whether they are getting fitter: a comparison panel against similar earlier runs, personal bests, same-route times, new findings E1, E2, E3 and W3, and a `/compare` page for any two runs.

**Architecture:** Pure comparison functions in `src/lib/comparison/` (matching, aggregates, deltas, wording) plus one loader that reads earlier runs' stored summaries. The run page and `/compare` call the loader on view (signed-in client, RLS). The Phase 4 engine gets the same earlier-runs data in its input and adds rules E1, E2, E3 and W3, stored through the existing `save_analysis`. No migration: `findings.rule_code` is text and every needed column exists.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind 4, Supabase, Vitest + Testing Library + axe, Recharts.

**Spec:** `docs/superpowers/specs/2026-12-08-phase-5-comparison-design.md` (decisions 1–23). Requirements: `docs/01-product-requirements.md` F10 and section 7 (E1–E3, W1); `docs/03-app-flow.md` (`/compare`, Activity detail comparison panel).

## Global Constraints

- "Faster" means whole-session pace from `moving_s` (walk breaks included, auto-pause excluded); route time is `moving_s` (spec decisions 1, 12).
- Similar: same `sport`, distance within 15 percent, `started_at` strictly earlier (decisions 3, 18). Same route: similar, start within 200 m, distance within 10 percent; runs without GPS (null `start_lat`/`start_lng`) never match (decision 4).
- Last-5 average pace = total moving time / total distance of the five most recent earlier similar runs; heart rate and cadence time-weighted by moving time; needs at least 2 similar runs (decisions 5, 6, 13). Best = fastest pace.
- Noise: pace change under 2 percent and heart-rate change of 3 bpm or less are "within normal variation" (decision 7).
- Efficiency = `distance_m / (avg_hr × moving_s / 60)` metres per beat, higher is better (decision 14).
- E1: strictly faster than every earlier running run's stored best effort for that label (longest: strictly further), at least one earlier running run must exist; one finding per run (decisions 8, 17). E2/E3 against last-5 average: E2 pace faster by more than 2 percent and avg HR equal or lower → Strength; E3 pace slower by more than 2 percent and avg HR higher by more than 3 bpm → Watch (decision 9). W3: run/walk only, running share vs average of last five similar run/walk runs, ±5 points (decisions 10, 16).
- E1–E3 and W3 only for `RUNNING_SPORTS` (decision 19). Not enough similar runs → not-assessed area `comparison`, reason `needs 2 similar earlier runs, has N` (decision 6).
- `ENGINE_VERSION` becomes `"4.1.0"` (decision 11). All thresholds in `src/lib/analysis/config.ts`.
- Voice rules: `docs/04-design-brief.md` section 1; no medical claims (E3 suggests rest, does not diagnose); every finding has numeric evidence.
- Repo rules: Write/Edit tools for files, keep LF endings, never commit anything from `activities/`, never put the service-role key in code or chat. **No Claude attribution: no `Co-Authored-By` trailer in commits, no "Generated with Claude Code" in PRs.** Commit per task on branch `phase-5`; never push without asking the owner.
- Before each commit: `npm run lint`, `npm run typecheck`, `npx prettier --check src docs`, and the focused tests; full `npm test` once per task before committing.

## Review Focus

1. A manual run among the earlier runs (no heart rate, cadence, GPS, segments or best efforts): comparisons skip the missing metric and never show NaN or 0 bpm.
2. The run being viewed, and runs with exactly the same `started_at`, never appear among its own earlier runs (including on re-check of an old run).
3. A run with `distance_m` 0 or `moving_s` 0 (a bad manual entry) on either side: no division by zero; it is left out of pace comparisons.
4. `/compare` with a deleted, unknown, non-UUID or identical second run: a clear message, never an error page.
5. Earlier runs of a different sport with a similar distance (a walk, a ride): never counted as similar or as a personal-best baseline.

Each line has a pinned test in the owning task below.

---

### Task 1: Comparison core (pure)

**Files:**

- Create: `src/lib/comparison/types.ts`, `src/lib/comparison/match.ts`, `src/lib/comparison/compare.ts`
- Modify: `src/lib/analysis/config.ts` (add `COMPARISON`)
- Test: `src/lib/comparison/match.test.ts`, `src/lib/comparison/compare.test.ts`

**Interfaces:**

- Produces (`types.ts`):
  ```ts
  export type BestLabel = "1km" | "1mi" | "5km" | "10km" | "longest";
  export type RunSummary = {
    id: string;
    name: string;
    startedAt: string;
    sport: string;
    distanceM: number;
    movingS: number;
    avgHr: number | null;
    avgCadenceSpm: number | null;
    startLat: number | null;
    startLng: number | null;
    isRunWalk: boolean;
    running: { paceSPerKm: number; sharePercent: number; avgHr: number | null } | null; // run/walk only
  };
  export type Aggregate = {
    count: number;
    paceSPerKm: number;
    avgHr: number | null;
    avgCadenceSpm: number | null;
    runningSharePercent: number | null;
  };
  export type MetricRow = {
    metric:
      | "time"
      | "pace"
      | "heartRate"
      | "efficiency"
      | "cadence"
      | "runningPace"
      | "runningShare"
      | "runningHr";
    thisValue: number | null;
    otherValue: number | null;
    text: string;
  };
  ```
- Produces (`match.ts`): `paceOf(r: RunSummary): number | null` (null when distance or time is 0), `isSimilar(target: RunSummary, other: RunSummary): boolean`, `isSameRoute(target: RunSummary, other: RunSummary): boolean`, `distanceBetweenM(aLat, aLng, bLat, bLng): number` (haversine).
- Produces (`compare.ts`): `lastFive(similar: RunSummary[]): Aggregate | null` (input most recent first; null under `MIN_SIMILAR`), `bestOf(similar: RunSummary[]): RunSummary | null`, `compareTo(target: RunSummary, other: RunSummary | Aggregate): MetricRow[]`, `describePaceChange(thisPace: number, otherPace: number): string`, `describeHrChange(thisHr: number, otherHr: number): string`, `efficiency(distanceM: number, movingS: number, avgHr: number | null): number | null`.
- Config: `export const COMPARISON = { similarDistance: 0.15, routeDistance: 0.1, routeStartM: 200, lastN: 5, minSimilar: 2, paceNoise: 0.02, hrNoiseBpm: 3, runShareChangePoints: 5 }`.

- [ ] **Step 1: Write failing tests**

`match.test.ts`:

- `isSimilar` true at exactly 15 percent distance difference (5000 vs 5750), false at 5751; false for a different `sport` (Review Focus 5); false when `other.startedAt === target.startedAt` or later (Review Focus 2); false when `other.id === target.id`.
- `isSameRoute` true at 199 m start distance and 10 percent distance, false at 201 m, false when either side has null `startLat` (decision 4).
- `paceOf` returns null for `distanceM: 0` or `movingS: 0` (Review Focus 3).

`compare.test.ts`:

- `lastFive` of runs [5000 m/1800 s, 10000 m/3000 s] gives pace `(1800+3000)/15` = 320 s/km (total time over total distance, not mean of paces); avg HR time-weighted: HR 150 for 1800 s and 160 for 3000 s → 156.25; returns null with one run; uses only the first five of seven; skips a run with null HR for the HR average and returns `avgHr: null` when none has HR (Review Focus 1).
- `bestOf` picks the fastest pace and ignores runs whose pace is null.
- `describePaceChange(360, 365)` → `"within normal variation"` (1.4 percent); `describePaceChange(350, 360)` → `"2.8% faster"`; `describePaceChange(370, 360)` → `"2.8% slower"`; exactly 2.0 percent → `"within normal variation"` (decision 7, "under 2 percent" is noise and "more than 2 percent" counts, so 2.0 is noise).
- `describeHrChange(153, 150)` → `"within normal variation"`; `(154, 150)` → `"4 bpm higher"`; `(146, 150)` → `"4 bpm lower"`.
- `efficiency(5000, 1800, 150)` → `5000 / (150 × 30)` ≈ 1.111; null when avgHr null or movingS 0.
- `compareTo` on a run/walk target includes `runningPace`, `runningShare`, `runningHr` rows; on a continuous target it does not; a metric missing on either side gives `text: "not recorded"` and never NaN.

- [ ] **Step 2: Run to see them fail:** `npx vitest run src/lib/comparison` → FAIL (modules missing).
- [ ] **Step 3: Implement** the three files and `COMPARISON` in config. Percent shown with one decimal; pace change percent = `(this - other) / other`.
- [ ] **Step 4: Run:** `npx vitest run src/lib/comparison` → PASS.
- [ ] **Step 5: Commit** `feat(comparison): matching, last-five average and change wording`.

### Task 2: Earlier-runs loader

**Files:**

- Create: `src/lib/comparison/load.ts`
- Test: `src/lib/comparison/load.test.ts`

**Interfaces:**

- Consumes: Task 1 types and `isSimilar`; `RUNNING_SPORTS` from `src/lib/analysis/config.ts`.
- Produces:

  ```ts
  export type EarlierBests = Partial<Record<BestLabel, number>>; // seconds; metres for "longest"
  export type History = {
    similar: RunSummary[]; // earlier similar runs, most recent first
    earlierBests: EarlierBests; // best over all earlier running runs
    hasEarlierRun: boolean; // any earlier run of a running sport
  };
  export async function loadRunSummary(
    db: SupabaseClient<Database>,
    userId: string,
    activityId: string,
  ): Promise<RunSummary | null>;
  export async function loadHistory(
    db: SupabaseClient<Database>,
    userId: string,
    target: RunSummary,
  ): Promise<History>;
  export async function loadBestEfforts(
    db: SupabaseClient<Database>,
    userId: string,
    activityId: string,
  ): Promise<EarlierBests>;
  ```

  Works with both the admin client and the signed-in client; every query filters `user_id = userId` explicitly. Throws on a query error.

- [ ] **Step 1: Write failing tests** with a fake Supabase client (follow the mocking pattern in `src/lib/analysis/server.test.ts`):
  - Candidate query uses `sport = target.sport`, `started_at < target.startedAt`, `distance_m` between `0.85×` and `1.15×` target distance, ordered `started_at desc`, limit 500; result rows pass through `isSimilar` (so an equal `started_at` row returned by a sloppy fake is still dropped).
  - `running` is filled only for run/walk rows, from their `activity_segments` (run segments of 30 s or more: pace = total run time / run distance, share = run time / total segment time × 100, HR time-weighted over run segments); segments are fetched in one `.in("activity_id", ids)` query for the run/walk runs among the first 5 similar runs plus the fastest one.
  - `earlierBests`: minimum `value_s` per label (maximum `value_m` for `longest`) over `best_efforts` joined to activities with `sport` in `RUNNING_SPORTS` and `started_at <` target; a walk's best efforts are ignored (Review Focus 5).
  - `hasEarlierRun` false when there is no earlier running run.
  - A query error throws.
- [ ] **Step 2:** `npx vitest run src/lib/comparison/load.test.ts` → FAIL.
- [ ] **Step 3: Implement** `load.ts`. The best-efforts minimum may be one query returning rows (aggregated in TypeScript) or SQL aggregation; keep it one round trip.
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Commit** `feat(comparison): load earlier runs and personal-best baselines`.

### Task 3: Engine rules E1, E2, E3, W3

**Files:**

- Create: `src/lib/analysis/rules/comparison.ts`, `src/lib/analysis/rules/comparison.test.ts`
- Modify: `src/lib/analysis/types.ts`, `src/lib/analysis/config.ts`, `src/lib/analysis/analyse.ts`, `src/lib/analysis/server.ts`, `src/lib/analysis/test-helpers.ts`, `src/lib/analysis/from-parsed.ts` (history `null`), `src/lib/analysis/analyse.test.ts`, `src/lib/analysis/server.test.ts`

**Interfaces:**

- Consumes: Task 1 `lastFive`, `paceOf`; Task 2 `History`, `loadRunSummary`, `loadHistory`, `loadBestEfforts`.
- Produces:
  - `AnalysisInput` gains `comparison: { self: RunSummary; ownBests: EarlierBests; history: History } | null` (null = comparison data not loaded, e.g. the local script; then E/W3 rules are silent and add no not-assessed entry).
  - `RuleCode` adds `"E1" | "E2" | "E3" | "W3"`; `NotAssessedArea` adds `"comparison"` (append to `AREA_ORDER` in `analyse.ts` after `"GPS"`).
  - `comparisonRules(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome[]` in `rules/comparison.ts`, called from `analyseActivity` only when `ctx.isRunning`.
  - Config: `ENGINE_VERSION = "4.1.0"`; `E1 = { priority: 5 }`, `E2 = { priority: 22 }`, `E3 = { priority: 18 }`, `W3 = { priority: 60 }`.
  - `makeInput` default `comparison: null` so every existing test stays valid.

- [ ] **Step 1: Write failing tests** in `rules/comparison.test.ts`:
  - E1: earlier bests `{ "5km": 1900 }`, own `{ "5km": 1850, "1km": 330 }`, `hasEarlierRun` true → one finding `E1`, kind `strength`, evidence includes `best5kmSeconds: 1850`, `previous5kmSeconds: 1900`, `best1kmSeconds: 330` (no earlier 1 km → counts as a best); own `5km` 1900 (tie) → no 5 km best; `hasEarlierRun` false → no finding, `assessed: false`, no not-assessed entry; `longest` uses metres (`bestLongestM`, `previousLongestM`).
  - E2: last five average pace 360, avg HR 150; this run pace 350 (2.8 percent faster), HR 150 → `E2` strength with evidence `thisPace: 350`, `usualPace: 360`, `changePercent: 2.8`, `thisHr: 150`, `usualHr: 150`, `comparedRuns: 5`; HR 151 → no E2; pace 354 (1.7 percent) → no E2.
  - E3: pace 370 (2.8 percent slower), HR 154 vs 150 → `E3` watch with suggestion mentioning rest and no diagnosis words ("ill", "sick", "infection" absent from title and explanation); HR 153 → no E3.
  - One similar run only → E2, E3, W3 `assessed: false` and one not-assessed entry `{ area: "comparison", reason: "needs 2 similar earlier runs, has 1" }`; E1 still assessed.
  - This run has no avg HR → E2/E3 `assessed: false` (no entry beyond the HR one Phase 4 already adds).
  - W3: run/walk, running share 52 vs average 46 of two earlier run/walk runs → `W3` strength (`changePoints: 6`); 41 vs 46 → `W3` kind `ok`; 49 vs 46 → no finding but assessed; continuous run → no W3, not assessed, no entry; fewer than two earlier run/walk similar runs → not assessed (covered by the `comparison` entry).
  - `comparison: null` → `comparisonRules` returns outcomes that are all `assessed: false` with no findings and no not-assessed entries.
  - Every finding's evidence is non-empty and numeric.
- In `analyse.test.ts`: a run/walk input with comparison history producing E3 Watch and two strengths gives verdict `solid` (decision 15); a walk (`sport: "walking"`) with history gets no E findings (Review Focus 5); determinism test still deep-equal.
- In `server.test.ts`: `loadAnalysisInput` fills `comparison` using `loadRunSummary`/`loadHistory`/`loadBestEfforts` and passes the analysed run's own `started_at` (re-check of an old run only sees earlier runs; Review Focus 2).
- [ ] **Step 2:** `npx vitest run src/lib/analysis` → new tests FAIL.
- [ ] **Step 3: Implement.** Wording within the voice rules; titles: E1 "New personal best", E2 "Faster at the same effort", E3 "Slower and working harder", W3 "Running more of the session" / "Running less of the session". Evidence keys follow the panel's key formatting (`…Pace` → m:ss /km, `…Hr` → bpm, `…Percent` → %, `…Seconds` → m:ss); add `…M` → km with two decimals to `formatEvidenceValue` in `src/app/(app)/activities/[id]/coaching-panel.tsx` with a test.
- [ ] **Step 4:** `npx vitest run src/lib/analysis "src/app/(app)/activities"` → PASS; `npx tsx scripts/analyse-fit.ts` on the owner's real run file still prints the Phase 4 findings (comparison null) and `engine 4.1.0`.
- [ ] **Step 5: Commit** `feat(analysis): personal best, fitter, slower-and-harder and running-share rules`.

### Task 4: Comparison panel on the run page

**Files:**

- Create: `src/app/(app)/activities/[id]/comparison-panel.tsx`, `src/app/(app)/activities/[id]/comparison-panel.test.tsx`
- Modify: `src/lib/activities/detail.ts` (load the comparison), `src/app/(app)/activities/[id]/page.tsx`, `src/app/(app)/activities/a11y.test.tsx`

**Interfaces:**

- Consumes: Tasks 1–2 (`loadRunSummary`, `loadHistory`, `loadBestEfforts`, `lastFive`, `bestOf`, `compareTo`, `isSameRoute`).
- Produces: `ActivityDetail` gains `comparison: ComparisonView | null` where

  ```ts
  type ComparisonView = {
    similarCount: number;
    recent: { run: RunSummary; rows: MetricRow[] } | null;
    best: { run: RunSummary; rows: MetricRow[] } | null;
    lastFive: { aggregate: Aggregate; rows: MetricRow[] } | null;
    route: { recent: RunSummary; fastest: RunSummary; timeText: string; count: number } | null;
    personalBests: { label: BestLabel; value: number; previous: number | null }[];
  };
  ```

  `ComparisonPanel({ activityId, view }: { activityId: string; view: ComparisonView | null })`. Null for non-running sports and manual runs with no distance.

- [ ] **Step 1: Write failing tests** (`comparison-panel.test.tsx`):
  - Heading "Compared with earlier runs"; rows "vs most recent similar run", "vs best similar run", "vs last 5 average"; each row shows pace with its change text (e.g. "6:03 /km · 2.8% faster") and heart rate, efficiency, cadence and time; run/walk runs also show running pace, running share and running heart rate.
  - 0 similar runs → "No similar earlier runs yet. Comparisons start after 2 more runs of about this distance."; 1 → "1 similar earlier run. One more is needed for the 5-run average." and still shows "vs most recent similar run".
  - Route: when `route` is set, "Same route: N earlier runs. Your time 32:10, fastest before 33:05, last time 33:40." with times as m:ss / h:mm:ss; a single earlier route run shows (decision 20).
  - Personal bests: "New personal best: 5 km 30:50 (was 31:40)"; none → section absent.
  - Each comparison row links to `/compare?a=<this>&b=<other>`; the last-5 row has no link.
  - A row metric with `text: "not recorded"` renders "not recorded", never "NaN" (Review Focus 1).
- In `a11y.test.tsx`: axe passes for the panel with full data and with the 0-runs state.
- In `detail.ts` tests: comparison is null for `sport: "walking"`; the loader is called with the signed-in client and the run's own summary.
- [ ] **Step 2:** `npx vitest run "src/app/(app)/activities" src/lib/activities` → FAIL.
- [ ] **Step 3: Implement.** Place the panel in the left column, first item of the details stack before `RunCharts` (inside the existing `showDetails` block; for a manual run render it even without charts), using the existing `Disclosure` with `defaultOpen`. Headings and text per the voice rules.
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Commit** `feat(activity): comparison panel with personal bests and route times`.

### Task 5: Re-check hint after importing older runs

**Files:**

- Modify: `src/app/api/activities/import/route.ts`, `src/app/(app)/import/import-client.tsx`, their tests

**Interfaces:**

- Produces: the import response for `status: "imported"` gains `olderThanExisting: boolean` (true when the user has a run with `started_at` later than the imported one).

- [ ] **Step 1: Write failing tests:** route returns `olderThanExisting: true` when a later run exists, false otherwise; the import summary shows "Some imported runs are older than runs you already had. Re-check all runs in Settings to update comparisons." with a link to `/settings` when any file reported true, and nothing otherwise.
- [ ] **Step 2:** `npx vitest run src/app/api/activities/import "src/app/(app)/import"` → FAIL.
- [ ] **Step 3: Implement** (one extra count query after a successful import, filtered by user id).
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Commit** `feat(import): suggest re-checking runs after importing older ones`.

### Task 6: `/compare` page

**Files:**

- Create: `src/app/(app)/compare/compare-view.tsx`, `src/app/(app)/compare/overlay-chart.tsx`, `src/lib/comparison/compare-page.ts`, tests beside each
- Modify: `src/app/(app)/compare/page.tsx` (replace the placeholder), `src/app/(app)/activities/[id]/page.tsx` (add a "Compare with…" link to `/compare?a=<id>`)

**Interfaces:**

- Consumes: Tasks 1–2; `isUuid` from `src/lib/activities/detail.ts`; `formatPace`, `formatDuration`, `formatHr`, `formatCadence` from `src/lib/format.ts`; Recharts.
- Produces: `loadComparePage(db, userId, a: string | undefined, b: string | undefined): Promise<ComparePageData>` with `state: "none" | "one" | "both"`, the two `RunSummary` values, each run's per-km splits (`activity_splits`: index, pace), `suggestions: RunSummary[]` (similar runs of `a`, most recent first, max 10), `recent: RunSummary[]` (latest 50 runs for the first picker), `differentSport: boolean`, `rows: MetricRow[]`, `summary: string`, and `error: "not_found" | "same_run" | null`.

- [ ] **Step 1: Write failing tests:**
  - No params → instructions and the 50 most recent runs to choose from.
  - `a` only → run A shown, suggestions are A's similar runs; no similar runs → "No similar earlier runs to suggest. Pick any run below."
  - Both → delta table (time, pace, heart rate, efficiency, cadence; run/walk rows when both are run/walk), summary sentence "Run A was 2.8% faster than run B." or "The difference is within normal variation.", links to both runs.
  - Different sports → warning "These are different sports, so the comparison is rough."
  - `b` unknown, deleted or non-UUID → "That run could not be found." with the pickers still shown; `a === b` → "Pick two different runs." (Review Focus 4). Never throws.
  - Overlay chart: one line per run, x = km, y = pace per km; renders up to the longer run's km count with the shorter line ending early; a visually hidden table lists km, pace A, pace B; manual runs without splits show "No splits recorded for <name>".
  - axe passes for none, one and both states.
- [ ] **Step 2:** `npx vitest run src/lib/comparison "src/app/(app)/compare"` → FAIL.
- [ ] **Step 3: Implement.** Pickers are plain GET forms (`<select name="a">`, `<select name="b">`, submit "Compare") so the page works without client JS; the chart follows the existing `metric-chart.tsx` styling.
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Commit** `feat(compare): compare any two runs with an overlay chart`.

### Task 7: Verify, review, document

**Files:** Modify `docs/completion.md`.

- [ ] **Step 1: Full checks:** `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run audit` → all exit 0 (format:check may flag only untracked `.claude/` files); quote the summary lines.
- [ ] **Step 2: Whole-branch code review** (final review in the execution skill); fix real findings test-first.
- [ ] **Step 3: Wording review:** list every new title, explanation, suggestion and panel line for the owner before deploy.
- [ ] **Step 4: Ask the owner before pushing.** After deploy: owner presses "Re-check all runs" (engine 4.1.0 marks results stale), imports at least two more similar runs, and checks the panel, the new findings and `/compare`.
- [ ] **Step 5: Update `docs/completion.md`** with Phase 5 status, decisions and deferred items; commit `docs: Phase 5 status` (after asking).
