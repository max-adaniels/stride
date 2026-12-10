# Phase 7a: Body log and weekly streak (design)

First of four Phase 7 pieces. The owner agreed this order on 2026-12-10: body log first, then edit/delete/export, then privacy zones, then the AI summary. Each piece gets its own branch and pull request.

## Intent

- **Body log (F19):** the owner wants their weight and basic details recorded next to their running, so they can see how these change over time. `/body` is still a placeholder.
- **Weekly streak:** after checking Phase 6 live, the owner asked for the Dashboard streak to count weeks instead of days, with a flame that gets bigger the more they run in a week. A daily streak breaks on every rest day, which works against the rest the coaching recommends.

## Goals

1. `/body` as in `docs/03-app-flow.md` ("/body: Body") and F19 in `docs/01-product-requirements.md`:
   - a details card: height in cm, and sex (optional, may be left blank)
   - an "Add measurement" form: date, weight in kg, body-fat % (optional), resting heart rate (optional), note (optional)
   - a weight chart with a 7-day average line, the ranges 4 weeks, 12 weeks, 1 year and all, plus the latest weight and the change over the range
   - an entries table where each entry can be edited or deleted
   - a suggestion card ("Use 52 bpm as your resting heart rate?") when the newest logged resting heart rate differs from the one in Settings. Accepting it writes it to Settings.
2. A weight overlay on the Trends distance chart, which the owner can switch on.
3. Watch weight: on Import, "Use these" on the "Your watch says" card also adds a body entry, so the card no longer says weight "is not saved yet".
4. A weekly streak on the Dashboard, replacing the daily streak, with a flame sized by the number of runs in the current week.

## Non-goals

- Edit/delete of runs, export, delete everything, privacy zones and the AI summary. Those are later Phase 7 pieces.
- The "observed" maximum heart rate suggestion in Settings (Phase 7 task list). It is deferred to a later piece, to keep this one small.

## Anti-goals

These would make the change a failure even if it works:

- Any weight target, goal weight, BMI judgement, calorie or diet advice, or coaching rule that uses weight. The app only records and charts.
- Changing Settings' resting heart rate without the owner confirming.
- A flame that grows with distance. It would reward the sudden jumps that rule T2 warns about.

## Constraints

- **Existing table `body_measurements`:**
  - one row per `(user_id, measured_on)`
  - weight 30–300 kg, numeric(5,1)
  - body fat 3–60 %, numeric(4,1)
  - resting heart rate 30–100
  - RLS is already in place
  - no migration is needed
- **Existing `profiles` columns:** `height_cm` (100–250) and `sex` (`female`, `male`, `other`, or null).
- **Validation messages:**
  - weight 30–300 kg
  - body fat 3–60 %
  - resting heart rate 30–100
  - the date is not in the future, judged in the profile time zone
  - a second entry for the same date shows "You already have an entry for this date, edit it instead"
- **Queries:** every query filters by `user_id`. Pages of more than 1,000 rows are read with `.range()`.
- **Dates:** dates are local dates in the profile time zone, and weeks start on Monday (as in Phase 6).
- **Accessibility:** charts have the hidden table the Phase 6 `TrendChart` gives. The flame's size is never the only signal, so the text says the run count.
- `/body` is not added to the main navigation. It is reached from Settings ("Body and personal details") and from the Trends weight overlay.

## Approaches

There is one sensible way, because it extends what Phase 6 built:

- **Chosen:** server components load the data, server actions save it (the pattern of `settings/actions.ts`), and pure, tested helpers do the 7-day average and the streak.
- **Rejected:**
  - Client-side fetching through API routes: it adds endpoints for no gain.
  - A separate charting setup for weight: `TrendChart` already has the line kind, the hidden table and named formats.

## Decisions

The owner made the agreed ones; the rest are the builder's calls (marked).

1. **Streak unit (owner):** consecutive weeks (Monday to Sunday, local) with at least 1 run. The current week keeps the streak going until it ends. If this week has no run yet, the streak counts back from last week. If last week also had none, the streak is 0.
2. **Flame size (owner):** set by the number of runs in the current week:
   - 0 runs: no flame
   - 1 run: small
   - 2 runs: medium
   - 3 or more: large
     It matches T1, where 3 a week is "Consistent training".
3. **Streak card text (builder's call):**
   - "6 weeks in a row" or "1 week", and "No current streak" when it is 0.
   - Under it: "3 runs this week" (or "No runs yet this week").
   - The rest line stays as it is ("Last run yesterday" and so on).
   - The flame is a decorative inline SVG (aria-hidden), in three sizes, using the existing accent colour tokens.
4. **Streak data (builder's call):**
   - A dedicated query reads the local start dates of all runs from the profile's start (`started_at` only, paged), because the 8 Dashboard weeks can't show a longer streak.
   - The weekly streak replaces `streakDays` in `buildDashboard`. The daily streak goes away.
5. **7-day average (builder's call):** for each entry date, the mean weight of the entries dated within that day and the 6 days before it. It is drawn as a second line. Weights are shown to 1 decimal place.
6. **Weight chart range (builder's call):**
   - It uses the Trends range rules: complete weeks plus the current week, and "all" from the first entry.
   - Points are per entry, not per week. The x axis is the date.
   - "Change over range" is the latest weight minus the first weight in the range. It is hidden when the range has fewer than 2 entries.
7. **Trends weight overlay (builder's call):**
   - A "Show weight" link toggles `?weight=1` and keeps the range.
   - It adds the weekly mean weight as a line on a second y axis of the distance chart.
   - Weeks without an entry have no point.
   - The overlay has a "Body" link to `/body`.
8. **Watch weight (builder's call):**
   - "Use these" adds an entry dated today, in the profile time zone, with the watch weight. It does this only if there is no entry for today yet, and never overwrites one.
   - The card says "Weight added to your body log" or "You already logged weight today".
9. **Resting heart rate suggestion (builder's call):** the card shows when the newest entry that has a resting heart rate differs from `profiles.resting_hr`.
   - Accepting it sets `resting_hr`, sets `hr_source` to `manual`, and asks for the same runs re-check that Settings uses after a heart-rate change.
   - "Not now" hides the card until a newer reading arrives. A `localStorage` key holding the dismissed entry id is enough.
10. **Entries table (builder's call):**
    - Newest first, 50 per page with "Show more".
    - Edit opens the same form filled in, in place.
    - Delete asks for confirmation inline, then deletes. It is a single row, so no undo.
11. **Empty state:** one sentence and the Add measurement form, as the app-flow doc says.

## Settled after the builder check (builder's calls)

- **Resting heart rate suggestion:** accepting it updates only `profiles.resting_hr` and never touches `hr_source`. `hr_source` describes the maximum heart rate (`saveProfile` sets it from `max_hr`). After the update, the card renders the existing `RecheckRuns` component (`settings/recheck-runs.tsx`) with `autoStart`, the same re-check Settings runs. This replaces Decision 9's mention of `hr_source`.
- **Dismissal key:** the `localStorage` key is per user, `stride:rhr-dismissed:<userId>`.
- **Watch weight:**
  - Adding the weight is separate from the profile values. A file with only a weight still adds the entry.
  - A weight outside 30–300 kg is skipped, and the card says "Watch weight is outside 30–300 kg, so it was not added"; the profile values still save.
  - The entry is dated today, in the profile time zone, because the watch's stored weight is not tied to the run's date.
- **Streak data:** start dates of all running activities, with no cap, `started_at` only, paged with `.range()`. It is computed on each load, so deleting or editing runs later changes it.
- **Details card:**
  - It has its own server action, `saveBodyDetails`. It upserts only `user_id`, `height_cm` and `sex`, so it can't wipe Settings fields.
  - Settings' `saveProfile` already leaves `height_cm` and `sex` alone.
  - Settings gets a "Body and personal details" link to `/body`.
- **Trends overlay:**
  - The "Show weight" link only appears when there is at least one entry.
  - The weekly value is the plain mean of that week's entries, with no 7-day smoothing.

## Left to the builder

File layout under `src/lib/body/` and `src/app/(app)/body/`, form component structure, chart sizes, test names.
