# Activity pages redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Line up the run page and the list page, and make the long tables collapsible.

**Architecture:** The run page uses one `lg` 12-column grid. The left 8 columns hold the map in row 1, and charts, zones and tables in row 2. The coach panel spans both rows on the right and is sticky. Tables are wrapped in a shared native `<details>` section. This is presentation only: no data changes.

**Tech Stack:** Next.js 15 App Router, React 19, Tailwind 4, Vitest + Testing Library + vitest-axe.

**Spec:** `docs/superpowers/specs/2026-12-08-activity-page-redesign-design.md`

## Global Constraints

- Use only the existing tokens (`surface`, `surface-2`, `border`, `muted`, `primary` and so on). No new colours or fonts.
- Section spacing is `space-y-6 md:space-y-8`.
- Table rows are 48 px tall, the header is sticky, and numeric columns are right-aligned (unchanged).
- Motion is used only under `motion-safe:`.
- Copy is sentence case, with no exclamation marks.

## Review Focus

- A run with exactly 1 split, segment or lap: the summary uses the singular ("1 lap", "1 km").
- A splits list whose last split is short: the km count in the summary uses the rounded total distance, not the row count.
- No full splits (fewer than two): the summary leaves out "fastest".
- Segments with zero total time: the summary leaves out the percentage instead of showing NaN.
- A closed `<details>`: the content is still in the DOM, so the existing tests that query rows keep passing.

---

### Task 1: Collapsible table section

**Files:**

- Modify: `src/app/(app)/activities/[id]/data-table.tsx`
- Modify: `src/app/(app)/activities/[id]/splits-table.tsx`, `segments-table.tsx`, `laps-table.tsx`
- Test: `src/app/(app)/activities/[id]/detail-parts.test.tsx`

**Interfaces:**

- Produces: `DataTable({ caption, heading, summary, defaultOpen = false, columns, children })`. `summary: string` is shown in `<summary>`, after the `h2`.
- Pure helpers, exported for tests:
  - `splitsSummary(splits): string`, for example "7 km · fastest 7:02".
  - `segmentsSummary(segments): string`, for example "24 segments · 72% running by time".
  - `lapsSummary(laps): string`, for example "7 laps".

- [ ] Write the failing tests:
  - The splits `<details>` has the `open` attribute.
  - The laps and segments `<details>` have no `open` attribute.
  - Each `h2` sits inside a `summary`.
  - The summary text for each table.
  - Singular and plural forms.
  - No "fastest" with fewer than two full splits.
  - No percentage with zero time.
- [ ] Run `npx vitest run "src/app/(app)/activities/[id]/detail-parts.test.tsx"` and confirm it fails.
- [ ] Implement the changes:
  - The `<details>` is a card (`rounded-xl border bg-surface`).
  - The `<summary>` is at least 48 px tall and holds the `h2`, the muted summary text and a `ChevronDown` icon (rotates 180° when open, `motion-safe:transition-transform`). It has a visible focus outline and `list-none` to hide the default marker.
  - The table region sits under a top border.
- [ ] Run the test file again and confirm it passes.

### Task 2: Run page layout, stats and zones

**Files:**

- Modify: `src/app/(app)/activities/[id]/page.tsx`, `stat-tile.tsx`, `zone-bar.tsx`, `loading.tsx`
- Test: `src/app/(app)/activities/[id]/page.test.tsx`

- [ ] Write the failing tests:
  - Splits, laps and segments each sit inside `.lg\:col-span-8`.
  - The secondary stats (Max heart rate, Cadence, Ascent, Descent, Calories) appear as a `dl` labelled "More stats".
  - There are exactly 4 headline `StatTile`s.
- [ ] Run the tests and confirm they fail.
- [ ] Implement the changes:
  - Headline tiles: `grid-cols-2 sm:grid-cols-4`.
  - Secondary stats: a `<section aria-label="More stats">` card containing a `dl` with `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`.
  - The zone bar and tables move into row 2 of the left column.
  - The zone list is `grid-cols-1 md:grid-cols-5`. On phones each item is a flex row; from `md` each item stacks.
  - The skeleton follows the same shape.
- [ ] Run the tests and confirm they pass. The existing "8/4 grid" test must still pass.

### Task 3: List page row alignment

**Files:**

- Modify: `src/app/(app)/activities/activity-row.tsx`
- Test: `src/app/(app)/activities/activity-row.test.tsx`

- [ ] Write the failing test: the stats `dl` has the classes `grid` and `sm:grid-cols-4`.
- [ ] Implement it: `dl` becomes `mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4`, and the list uses `space-y-3` (unchanged).
- [ ] Run the tests and confirm they pass.

### Task 4: Verify

- [ ] Run `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. All must exit 0.
- [ ] Ask the owner before committing.
