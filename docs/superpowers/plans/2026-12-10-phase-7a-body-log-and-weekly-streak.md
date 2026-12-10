# Phase 7a: Body Log and Weekly Streak Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `/body`, with personal details, the measurement log, a weight chart with a 7-day average, and a resting heart rate suggestion. Add the weight overlay on Trends and save watch weight on Import. Replace the Dashboard's daily streak with a weekly streak and a flame sized by this week's runs.

**Architecture:**

- Pure, tested helpers live in `src/lib/body/` (validation, 7-day average, range series) and `src/lib/trends/streak.ts`.
- Loaders filter by `user_id` and page with `.range()`.
- Server components render the pages, and server actions save (the pattern of `settings/actions.ts`).
- Client components are only the forms, the table and the suggestion card.
- No migration: `body_measurements`, `profiles.height_cm` and `profiles.sex` already exist.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase, zod, Recharts 3 through `TrendChart`, Vitest with Testing Library and vitest-axe, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-7a-body-log-and-weekly-streak-design.md` (read its "Decisions" and "Settled after the builder check" sections; the latter overrides Decision 9 on `hr_source`).

## Global Constraints

- **Only record and chart:** no weight target, goal weight, BMI judgement, calorie or diet advice, and no coaching rule that uses weight, anywhere in copy or code.
- **Limits:** weight 30–300 kg (1 decimal place), body fat 3–60 % (1 decimal place), resting heart rate 30–100 (integer), height 100–250 cm, sex `female` | `male` | `other` | blank, note ≤ 500 characters.
- **Dates:** the date may not be in the future in the profile time zone. A second entry for a date shows exactly "You already have an entry for this date, edit it instead". Postgres unique violation code `23505`.
- **Queries:** every query filters by `user_id`. Reads that can pass 1,000 rows page with `.range()` and order by a unique tie-breaker (`id`).
- **Dates and weeks:** local dates in the profile time zone (`getProfileTimezone`, `localDate`). Weeks start on Monday (`weekStart`).
- **Server and client props:** server components pass only serialisable props to client components (Phase 6's `client-props.test.tsx` checks this; extend it for new client components that take props from server views).
- **Charts and flame:** charts go through `TrendChart`, so each keeps its hidden table. The flame is `aria-hidden`; the run count is always in text.
- **Navigation:** `/body` is not added to main navigation.
- **Commits:** no Co-Authored-By trailer and no "Generated with" line.

## Review Focus

1. **Editing an entry onto another entry's date:** the duplicate-date message must appear, not a raw database error. Pinned in Task 3.
2. **Owner in a time zone ahead of UTC, adding today's entry just after local midnight:** it must be accepted, not called "in the future". Pinned in Task 1.
3. **No resting heart rate in Settings yet:** a logged reading must still be suggested. Pinned in Task 1 (`restingHrSuggestion`).
4. **A streak that spans more than 8 weeks or crosses a year boundary:** it must count correctly. Pinned in Task 2.
5. **A watch file whose weight is outside 30–300 kg:** the entry is skipped with the message, and the profile values still save. Pinned in Task 6.

---

### Task 1: Body core (validation, 7-day average, chart series, suggestion)

**Files:**

- Create: `src/lib/body/schema.ts`, `src/lib/body/weight.ts`, `src/lib/body/types.ts`
- Test: `src/lib/body/schema.test.ts`, `src/lib/body/weight.test.ts`

**Interfaces:**

- Produces:
  - `type BodyEntry = { id: string; measuredOn: string; weightKg: number; bodyFatPct: number | null; restingHr: number | null; note: string | null }`
  - `measurementSchema(timeZone: string, now?: Date)`: a zod schema over form strings giving `{ id: string | null; measured_on: string; weight_kg: number; body_fat_pct: number | null; resting_hr: number | null; note: string | null }`
  - `bodyDetailsSchema`: zod, giving `{ height_cm: number | null; sex: "female" | "male" | "other" | null }`
  - `sevenDayAverage(entries: BodyEntry[]): { date: string; average: number }[]`: oldest first, one row per entry date
  - `weightSeries(entries: BodyEntry[], range: Range): { rows: { date: string; weight: number; average: number }[]; latest: number | null; change: number | null }`
  - `weeklyMeanWeight(entries: BodyEntry[], weekStarts: string[]): (number | null)[]`
  - `restingHrSuggestion(entries: BodyEntry[], current: number | null): { entryId: string; value: number } | null`

- [ ] **Step 1: Write the failing tests**
  - `schema.test.ts`:
    - "accepts a valid entry and rounds weight to 1 decimal place": `"72.46"` gives `72.5`.
    - "rejects weight 29.9 and 300.1 with 'Weight must be between 30 and 300 kg'".
    - "rejects body fat 2.9 and resting heart rate 101".
    - "blank optional fields become null".
    - "rejects tomorrow with 'The date can't be in the future'".
    - "accepts today in Pacific/Auckland at 00:30 local when UTC is still yesterday": `now = new Date("2026-12-09T11:30:00Z")`, date `2026-12-10`, tz `Pacific/Auckland`, valid.
    - "details: height 99 rejected, blank sex becomes null".
  - `weight.test.ts`:
    - "averages each date with entries in the 6 days before": entries 1 Dec 70, 3 Dec 72, 8 Dec 74 give averages 70, 71, 73. The 8 Dec window is 2–8 Dec and holds 72 and 74.
    - "weightSeries keeps only entries from range.from, latest and change": change = latest − first in range, rounded to 1 decimal place.
    - "change is null with fewer than 2 entries in range".
    - "weeklyMeanWeight gives null for weeks without entries".
    - "restingHrSuggestion":
      - newest entry with a resting heart rate of 52 against current 55 suggests `{ value: 52 }`
      - equal to current gives null
      - current null with a reading suggests it
      - newest entry without a resting heart rate is skipped in favour of the next one that has one

- [ ] **Step 2: Run them**
      Run: `npx vitest run src/lib/body`. Expected: FAIL, because the modules don't exist yet.

- [ ] **Step 3: Implement**
  - Copy the preprocess pattern from `src/lib/profile.ts`.
  - For the future check, compare `measured_on` with `localDate(now.toISOString(), timeZone)`.
  - Error copy:
    - "Weight must be between 30 and 300 kg"
    - "Body fat must be between 3 and 60%"
    - "Resting heart rate must be between 30 and 100"
    - "The date can't be in the future"
    - "Height must be between 100 and 250 cm"

- [ ] **Step 4: Run them**
      Run: `npx vitest run src/lib/body`. Expected: all pass.

- [ ] **Step 5: Commit** (only when the owner has said commits are fine for this run): `feat: body log validation and weight series`

### Task 2: Weekly streak and flame on the Dashboard

**Files:**

- Create: `src/lib/trends/streak.ts`, `src/components/streak-flame.tsx`
- Modify: `src/lib/trends/dashboard.ts` (remove `streakDays`), `src/lib/trends/load.ts` (add `loadRunDates`), `src/app/(app)/(home)/page.tsx`, `src/app/(app)/(home)/dashboard-view.tsx`
- Test: `src/lib/trends/streak.test.ts`, `src/lib/trends/load.test.ts`, `src/app/(app)/(home)/dashboard-view.test.tsx`, `src/lib/trends/dashboard.test.ts`

**Interfaces:**

- Produces:
  - `weeklyStreak(dates: string[], today: string): { weeks: number; runsThisWeek: number }`, where `dates` are local run dates, unsorted, with possible duplicates
  - `flameSize(runsThisWeek: number): "none" | "small" | "medium" | "large"`
  - `loadRunDates(db, userId, timeZone): Promise<string[]>`
  - `DashboardNumbers` loses `streakDays` and gains `streak: { weeks: number; runsThisWeek: number }`

- [ ] **Step 1: Write the failing tests**
  - `streak.test.ts` (today Wed 2026-12-09):
    - "runs in this week and the 2 before count 3 weeks".
    - "no run this week yet counts back from last week".
    - "no run this week or last week is 0".
    - "a gap week ends the streak".
    - "counts across a year boundary and past 8 weeks": 12 consecutive weeks from 2025-12-22 give 12 when today is 2026-03-11.
    - "runsThisWeek counts runs, not days": 2 runs on the same date count 2.
    - "flameSize": 0 is none, 1 small, 2 medium, 3 and 7 large.
  - `load.test.ts`: "loadRunDates pages, filters running sports and user, orders by started_at then id".
  - `dashboard-view.test.tsx`:
    - "shows '6 weeks in a row' and '3 runs this week' with a large flame (data-size='large', aria-hidden)"
    - "shows 'No current streak' and 'No runs yet this week' with no flame"
    - "'1 week in a row' singular"

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement**
  - `weeklyStreak`:
    - Build a set of week starts.
    - Start at this week if it has a run. Otherwise start at last week, and return 0 weeks if last week has none.
    - Walk back 7 days at a time while the week is in the set.
    - `runsThisWeek` is the count of `dates` that are ≥ `weekStart(today)`. Pass one date per run, so duplicates count as runs.
  - `loadRunDates`: selects `started_at` only, with `RUNNING_SPORTS`, paged, ordered, and maps through `localDate`.
  - `StreakFlame({ size })`: an inline SVG flame, `aria-hidden`, `data-size`. Heights are small 20px, medium 28px, large 36px. The fill is the accent token. Renders nothing for `"none"`.
  - In the view, the streak card text is:
    - `"{n} weeks in a row"` or `"1 week in a row"`, or "No current streak"
    - then `"{n} runs this week"` or `"1 run this week"`, or "No runs yet this week"
    - the rest line stays as it is
  - The Dashboard page loads `loadRunDates` in its existing `Promise.all`.

- [ ] **Step 4: Run**
      Run: `npx vitest run src/lib/trends "src/app/(app)/(home)" "src/app/(app)/client-props.test.tsx"`. Expected: all pass.

- [ ] **Step 5: Commit:** `feat: weekly streak with a flame on the Dashboard`

### Task 3: Body data access and server actions

**Files:**

- Create: `src/lib/body/load.ts`, `src/app/(app)/body/actions.ts`
- Test: `src/lib/body/load.test.ts`, `src/app/(app)/body/actions.test.ts` (mock the Supabase client the way `settings/actions.test.ts` does)

**Interfaces:**

- Consumes: Task 1 schemas and `BodyEntry`.
- Produces:
  - `loadBodyEntries(db, userId): Promise<BodyEntry[]>`: all entries, newest first, paged, with `measured_on` desc and `id` as the tie-breaker
  - `loadBodyDetails(db, userId): Promise<{ heightCm: number | null; sex: "female" | "male" | "other" | null; restingHr: number | null }>`
  - Server actions, all with the state type `type BodyState = { status: "idle" | "saved" | "error"; fieldErrors?: Record<string, string>; savedAt?: number }`:
    - `saveBodyDetails(prev, formData): Promise<BodyState>`
    - `saveMeasurement(prev, formData): Promise<BodyState>`: inserts when `id` is blank, otherwise updates
    - `deleteMeasurement(id: string): Promise<{ ok: boolean }>`
    - `acceptRestingHr(value: number): Promise<{ ok: boolean; totalRuns: number }>`

- [ ] **Step 1: Write the failing tests**
  - "saveMeasurement inserts with user_id and the parsed values".
  - "saveMeasurement on a duplicate date (error code 23505), on insert or on edit, returns fieldErrors.measured_on = 'You already have an entry for this date, edit it instead'".
  - "update and delete filter by both id and user_id".
  - "saveBodyDetails upserts only user_id, height_cm and sex".
  - "acceptRestingHr updates only resting_hr (no hr_source), rejects values outside 30–100, and returns the user's running activity count".
  - "signed out returns status error and writes nothing".
  - "loadBodyEntries pages past 1,000 rows".

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** Every action calls `revalidatePath("/body")`. `acceptRestingHr` also revalidates `/settings`.

- [ ] **Step 4: Run** `npx vitest run src/lib/body "src/app/(app)/body"`. Expected: pass.

- [ ] **Step 5: Commit:** `feat: body log data and actions`

### Task 4: The /body page

**Files:**

- Modify: `src/app/(app)/body/page.tsx` (replaces the placeholder), `src/app/(app)/settings/page.tsx` or `settings-form.tsx` (add the "Body and personal details" link to `/body`), `src/components/trend-chart.tsx` (add the `kg` format)
- Create, under `src/app/(app)/body/`:
  - `body-view.tsx` (server)
  - `details-form.tsx` (client)
  - `measurement-form.tsx` (client)
  - `entries-table.tsx` (client)
  - `rhr-suggestion.tsx` (client)
  - `loading.tsx`
- Test: `src/app/(app)/body/body-view.test.tsx`, `src/app/(app)/body/measurement-form.test.tsx`, `src/app/(app)/body/rhr-suggestion.test.tsx`, plus a case in `src/app/(app)/client-props.test.tsx`

**Interfaces:**

- Consumes: Tasks 1 and 3, `parseRange`/`RANGES` from `src/lib/trends/range.ts`, `TrendChart`, and `RecheckRuns` from `src/app/(app)/settings/recheck-runs.tsx`.
- Produces: `BodyView({ data: { timeZone, today, userId, range, details, entries, suggestion } })`.
- `ChartFormat` gains `"kg"`, which formats as `` `${v.toFixed(1)} kg` ``.

- [ ] **Step 1: Write the failing tests**
  - `body-view.test.tsx`:
    - "empty: one sentence, the Add measurement form and no chart".
    - "with entries:
      - h1 'Body'
      - range nav `/body?range=` with aria-current
      - latest weight '74.0 kg'
      - change '+2.0 kg over 12 weeks'
      - a chart titled 'Weight' with the series 'Weight' and '7-day average'
      - a table row per entry".
    - "never shows a target, goal or BMI text": the text contains none of /target|goal|BMI|calorie|diet/i.
    - "no accessibility violations".
  - `measurement-form.test.tsx`:
    - "shows field errors from the action state".
    - "the edit mode pre-fills values and has a hidden id".
  - `rhr-suggestion.test.tsx`:
    - "shows 'Use 52 bpm as your resting heart rate?'".
    - "'Not now' stores the entry id under `stride:rhr-dismissed:<userId>` and hides the card".
    - "a stored id equal to the suggestion's entryId keeps it hidden".
    - "accepting calls acceptRestingHr and then renders RecheckRuns with autoStart".
  - `client-props.test.tsx`: "Body: server view hands client components no function props".

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement**
  - `page.tsx`:
    - auth redirect
    - time zone, `today`, and `parseRange(params.range, today)`
    - loads entries and details together
    - suggestion from `restingHrSuggestion(entries, details.restingHr)`
  - Chart rows: `label` is a short date via `dayLabel`; the values are `weight` and `average`.
  - Change text uses a sign: `+2.0 kg` or `−1.5 kg`, with a minus sign, never coloured green or red as good or bad.
  - The table shows date, weight, body fat, resting heart rate, note, and Edit / Delete.
  - Delete confirms inline ("Delete this entry?" with "Delete" and "Cancel").
  - "Show more" reveals 50 more rows at a time.

- [ ] **Step 4: Run** `npx vitest run "src/app/(app)/body" "src/app/(app)/settings" "src/app/(app)/client-props.test.tsx" src/components`. Expected: pass.

- [ ] **Step 5: Commit:** `feat: body page with weight chart and entries`

### Task 5: Weight overlay on the Trends distance chart

**Files:**

- Modify: `src/components/trend-chart.tsx` (optional overlay line on a right axis), `src/app/(app)/trends/page.tsx`, `src/app/(app)/trends/trends-view.tsx`
- Test: `src/components/trend-chart.test.tsx` (create it if missing), `src/app/(app)/trends/trends-view.test.tsx`

**Interfaces:**

- Consumes: `weeklyMeanWeight` (Task 1) and `loadBodyEntries` (Task 3).
- Produces:
  - `TrendChart` gains `overlay?: { key: string; label: string; colour: string; format: ChartFormat }`, drawn as a line on a right y axis. The overlay's values appear as a column in the hidden table.
  - `TrendsView` props gain `weight: { show: boolean; available: boolean; values: (number | null)[] }`.

- [ ] **Step 1: Write the failing tests**
  - "TrendChart overlay adds a 'Weight' column to the hidden table with '72.5 kg' and '–' for gaps".
  - TrendsView:
    - "no entries: no 'Show weight' link".
    - "entries, not shown: link 'Show weight' to `/trends?range=12w&weight=1`".
    - "shown: link 'Hide weight' and a 'Body' link to `/body`, and the distance chart has the overlay".
    - "the overlay is only on the distance chart and only with weekly buckets": with monthly buckets there is no overlay and the link says "Weight is shown on weekly ranges".

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement**
  - The Trends page reads `weight=1`.
  - It loads entries only when there's a reason to: it always does a cheap `count` (head) for `available`, and loads entries only when `show` is set.
  - Weekly means are worked out over the bucket starts.

- [ ] **Step 4: Run** `npx vitest run src/components "src/app/(app)/trends" "src/app/(app)/client-props.test.tsx"`. Expected: pass.

- [ ] **Step 5: Commit:** `feat: weight overlay on the Trends distance chart`

### Task 6: Watch weight on Import

**Files:**

- Modify: `src/app/(app)/import/actions.ts` (`applyWatchProfile`), `src/app/(app)/import/watch-card.tsx`
- Test: `src/app/(app)/import/actions.test.ts`, `src/app/(app)/import/watch-card.test.tsx`

**Interfaces:**

- Produces: `ApplyResult` success gains `weight: "added" | "exists" | "out_of_range" | "none"`.

- [ ] **Step 1: Write the failing tests**
  - "adds an entry dated today (profile time zone) with the watch weight, rounded to 1 decimal place".
  - "an existing entry today gives weight 'exists' and is not overwritten": the insert hits 23505, or a prior select finds a row.
  - "weight 25 gives 'out_of_range'; the profile values still save".
  - "weight only (no heart-rate values) still adds the entry and does not write hr_source".
  - Card messages, one for each result:
    - "Weight added to your body log"
    - "You already logged weight today"
    - "Watch weight is outside 30–300 kg, so it was not added"
  - The card no longer contains "not saved yet".

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement.** Skip the profile upsert when the only value is weight.

- [ ] **Step 4: Run** `npx vitest run "src/app/(app)/import"`. Expected: pass.

- [ ] **Step 5: Commit:** `feat: save watch weight to the body log`

### Task 7: Docs, end-to-end checks, full verification

**Files:**

- Modify: `e2e/activities.spec.ts` (add `/body` and `/body?range=all` to the signed-out redirect list), `docs/completion.md` (Phase 7a section and status row; Phase 7 is split into 7a–7d)

- [ ] **Step 1:** Add the e2e paths. Then run `npm run test:e2e`. Expected: all pass.
- [ ] **Step 2:** Run `npx prettier --check` on the changed files, then `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Expected: all clean. Record the counts in `docs/completion.md`.
- [ ] **Step 3:** Final whole-branch review on the most capable model, with this plan's Review Focus.
- [ ] **Step 4:** Ask the owner before committing, pushing or opening the PR.
