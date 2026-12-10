# Phase 6: Dashboard and Trends Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Dashboard (`/`) and Trends (`/trends`) placeholders with a weekly summary, the last run, 8-week bars, streak, personal bests, weekly or monthly charts and period coaching (rules T1 to T5).

**Architecture:** A pure module `src/lib/trends/` turns a list of run summaries into week (or month) buckets, dashboard numbers and period findings. One loader reads the runs a page needs from Supabase. Both pages are server components. Charts are small client components on Recharts, each with a hidden table for screen readers. Period findings are worked out on every page view and are not stored, so there is no migration.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Tailwind 4, Supabase, Recharts, Vitest, Testing Library, axe.

**Spec:** `docs/01-product-requirements.md` (F11, F12, period rules T1 to T5), `docs/03-app-flow.md` (`/` and `/trends`), `docs/06-implementation-plan.md` (Phase 6). The owner chose to skip the design discussion ("just dive in"), so the calls below are mine.

## Decisions (my calls, owner did not review)

1. **Period findings are computed on view, not cached** in `findings`. One owner and at most a few hundred runs make this cheap; it needs no migration and can never go stale. Cost if wrong: add a cache later.
2. **Weeks are computed in code, not from the `weekly_stats` view**, using the profile time zone. The view hard-codes Africa/Johannesburg and lacks zone seconds and running stretches.
3. **Weeks start on Monday** (as `date_trunc('week')` does).
4. **Running sports only** (`running`, `trail_running`, `treadmill`), as in `weekly_stats` and `RUNNING_SPORTS`.
5. **Period rules use completed weeks only.** The current week is in the charts (labelled "so far") but not in T1 to T4, so a Monday does not look like a collapse in volume. T5 also counts the current week (changed after review: a streak matters while it is happening).
6. **The range's weeks start at the later of the range start and the week of the first run** (so "all" and "1 year" are not padded with empty weeks before the first run). Each range is that many complete weeks plus the current one (changed after review: otherwise "4 weeks" could never reach 4 complete weeks). With no runs there are no buckets and the page shows Import. Minimum for period findings: 4 completed weeks; otherwise "Period coaching needs 4 complete weeks of runs. You have N, so M more to go."
7. **T3 uses whole-session time in zones** (`activities.hr_zone_seconds`), walk breaks included, matching Phase 5's "whole session" decision; W2 already flags running that is too hard. Needs at least 3 runs with zone data.
8. **T4 efficiency is metres per heartbeat** (speed in m/min over heart rate), the same measure as Phase 5's comparison. For run/walk runs it uses running stretches only (pace and HR from run segments of 30 s or more). It compares the average of the first 4 against the last 4 of the latest 8 completed weeks in the range, needs at least 2 runs with heart rate in each half, and needs 8 completed weeks. Reason: "pace at zone 2 heart rate" needs runs held in zone 2, which run/walk sessions rarely are; metres per beat gives the same signal from every run.
9. **T1** gives the average runs per week (under 2 Problem, 3 or more Strength, otherwise OK) plus a separate Watch for any gap over 7 days between runs in the range, or from the last run to the end of last week (added after review). The average is compared unrounded and shown rounded down.
10. **T2** compares the latest completed week with the average of the 4 weeks before it (needs 5 completed weeks and a non-zero average): over 30 percent Problem, over 20 percent Watch, between minus 10 and plus 10 percent Strength, otherwise OK.
11. **T5** is a Watch when 5 or more consecutive local days in the range each have a run; it is silent otherwise.
12. **Buckets are weekly** unless the range spans more than 53 weeks, then monthly.
13. **Lists:** "What to change" = Problem and Watch; "What's working" = Strength; "Worth knowing" = OK. Each finding shows its evidence. Rules without enough data list a "Not assessed" line, as on the run page.
14. **Dashboard streak** = consecutive local days with a run ending today or yesterday; **rest days** = whole days since the last run. Personal bests: the current best per distance (1 km, 1 mile, 5 km, 10 km, longest), each linking to its run.
15. **Last run's top finding:** the first by the run page's order (priority, then rule code), Problems and Watches first.
16. **Left out (Phase 7):** weight overlay, AI summary block.

## Global Constraints

- Every Supabase query filters by `user_id`, as the comparison loader does.
- All dates shown in the profile time zone (`getProfileTimezone`).
- Units: kilometres, paces as m:ss /km (`formatPace`), times via `formatDuration`.
- Charts: no colour-only meaning; every chart has a text alternative (hidden table).
- Accessibility: pages pass axe in component tests.
- Dashboard under 2 s with 1,000 activities: the Dashboard reads only the last 9 weeks of runs, one last run with its findings, and one row per personal-best distance.
- Supabase returns at most 1,000 rows per request: the Trends loader pages through with `.range()`.
- Web Worker rule from CLAUDE.md does not apply (no workers here).

## Review Focus

1. A run late on a Sunday night in local time belongs to that week, not the next (time zone).
2. Weeks with no runs appear as zero bars, not gaps, and do not break T1 to T4.
3. A range with runs only in the current week: charts show it, period coaching says it needs more weeks.
4. Runs without heart rate or zone data: T3 and T4 skip them and say so instead of dividing by zero.
5. More than 1,000 runs for "all": the loader returns every run.

---

### Task 1: Buckets and dates (`src/lib/trends/weeks.ts`)

**Files:** Create `src/lib/trends/types.ts`, `src/lib/trends/weeks.ts`, `src/lib/trends/test-helpers.ts`; Test `src/lib/trends/weeks.test.ts`.

**Interfaces (produces):**

- `TrendRun = { id: string; name: string; startedAt: string; distanceM: number; movingS: number; avgHr: number | null; zoneSeconds: number[] | null; isRunWalk: boolean; running: { paceSPerKm: number; avgHr: number | null } | null }`
- `Bucket = { start: string /* YYYY-MM-DD */; runs: number; distanceM: number; movingS: number; paceSPerKm: number | null; avgHr: number | null; zoneSeconds: number[] /* 5 */; efficiency: number | null; partial: boolean }`
- `localDate(iso: string, timeZone: string): string`, `weekStart(date: string): string`, `addDays(date: string, n: number): string`, `daysBetween(a: string, b: string): number`
- `runEfficiency(run: TrendRun): number | null` (metres per beat; running stretches for run/walk)
- `buildBuckets(runs: TrendRun[], opts: { from: string; to: string; unit: "week" | "month"; timeZone: string; today: string }): Bucket[]` — one bucket per week (or month) from `from` to `to` inclusive, empty ones included; pace = total moving time over total distance; HR weighted by moving time over runs with HR; efficiency = mean of run efficiencies; `partial` true for the bucket containing `today`.

Tests: Sunday 23:30 local (21:30Z in Johannesburg) lands in that week; empty weeks are zeros with null pace; HR weighting; run/walk efficiency uses `running`; monthly buckets; `partial`.

### Task 2: Period rules (`src/lib/trends/period.ts`)

**Interfaces:** consumes Task 1. Produces `PeriodCode = "T1" | "T2" | "T3" | "T4" | "T5"`, `PeriodFinding = { code; kind: FindingKind; title; explanation; suggestion: string | null; evidence: Evidence; priority: number }`, `PeriodResult = { completeWeeks: number; needWeeks: number | null; findings: PeriodFinding[]; notAssessed: { area: string; reason: string }[] }`, and `assessPeriod(runs: TrendRun[], opts: { from: string; today: string; timeZone: string }): PeriodResult`. Thresholds go in `PERIOD` in `src/lib/analysis/config.ts`.

Tests per rule and outcome: T1 Problem/OK/Strength and gap Watch; T2 Problem/Watch/Strength/OK and not assessed under 5 weeks; T3 Problem/OK/Strength and not assessed under 3 runs with zones; T4 Strength/OK/Watch and not assessed; T5 Watch and silence; fewer than 4 completed weeks returns `needWeeks` and no findings.

### Task 3: Dashboard numbers (`src/lib/trends/dashboard.ts`)

Produces `buildDashboard(runs: TrendRun[], opts: { today: string; timeZone: string }): { thisWeek: Bucket; lastWeek: Bucket; weeks: Bucket[] /* 8, oldest first */; streakDays: number; restDays: number | null }`.

Tests: this week vs last; 8 buckets; streak ending today, ending yesterday, broken; rest days; no runs.

### Task 4: Loader (`src/lib/trends/load.ts`)

Produces `loadTrendRuns(db, userId, fromIso: string | null): Promise<TrendRun[]>` (pages of 1,000; run/walk running numbers from `activity_segments`, reusing the comparison loader's `runningFrom`, exported), `loadLastRun(db, userId)` (latest running activity with verdict, route and its top finding), `loadCurrentBests(db, userId)` (best per label, with activity id and date). Every query filters by `user_id`. Tests with the fake client pattern from `src/lib/comparison/load.test.ts`, including the paging case.

### Task 5: Dashboard page

**Files:** `src/app/(app)/page.tsx`, `src/app/(app)/dashboard-view.tsx` (+ test), `src/app/(app)/week-bars.tsx` (client chart), `src/app/(app)/loading.tsx`, `src/app/(app)/error.tsx`.

Empty state ("Welcome to Stride" + Import runs link) when there are no running activities; week cards with "vs last week"; last-run card (route thumb, name link, date, distance, time, pace, verdict, top finding); 8-week bars linking to `/trends`; streak and rest days; personal bests strip. Tests: renders numbers, empty state, axe.

### Task 6: Trends page

**Files:** `src/app/(app)/trends/page.tsx`, `trends-view.tsx` (+ test), `trend-chart.tsx` (client; bar or line, optional stacked zones, hidden table), `src/lib/trends/range.ts` (+ test: `parseRange("4w"|"12w"|"1y"|"all", today)`), `loading.tsx`, `error.tsx`.

Range links (plain GET `?range=`), charts for weekly distance, average pace, average heart rate, time in zones, efficiency and runs per week; "What to change", "What's working", "Worth knowing" with evidence; "Not assessed" lines; the "needs N more weeks" message. Tests: range parsing, lists, needs-more message, axe.

### Task 7: Finish

Update `docs/completion.md` (Phase 6 section, status table), e2e signed-out redirect for `/trends`, run Prettier, lint, typecheck, unit tests, e2e and build, final review, PR.
