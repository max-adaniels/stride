# Activity pages: layout and collapsible tables

Date: 2026-12-08. Size: small change (layout and presentation only; no data or engine changes).

## Why

The owner says the activity pages look simple and misaligned and the tables need to be collapsible. On the run page, the stat grid leaves a lone Calories tile. The zone bar and tables also break out to full width under the 8 + 4 grid, so the right edge jumps partway down. On the list page, each row's stats wrap freely, so the values don't line up between runs.

## Approaches

- **A. Notebook with coach beside (chosen).** One 8 + 4 grid for the whole page. Everything except the coach panel sits in the left column, and the coach panel stays sticky in the right column all the way down. This is the smallest change from today, and it gives one left edge and one right edge.
- B. Coach first. The coaching summary goes in a banner at the top, with full-width sections below. Rejected by the owner, and it is a bigger change.
- C. Tabs for overview, charts and tables. Not offered, because tabs hide data and make comparing harder.

## Design

**Run page (`src/app/(app)/activities/[id]/`)**

- Header: title and date as today, with the Edit button.
- Headline stats: 4 tiles (distance, moving time, average pace, average heart rate) in 2 columns, and 4 from `lg`. On tablets, 4 columns would push a value like "1:02:15" out of its tile. Units are set small next to the number, as the brief's stat tile asks.
- Secondary stats: max heart rate, cadence, ascent, descent and calories go in one quiet card. The card is a grid with 2 columns, 3 from `sm` and 5 from `lg`, with a small label over the value.
- Body: an `lg` 12-column grid. The left 8 columns hold the map, then the charts, the zone bar, segments, splits and laps. The right 4 columns hold the coach panel, sticky. On phones the order is map, coach panel, charts, then the rest.
- Zone bar: on phones the zones become a 1-column list of rows (swatch, Z label, bpm range, time). From `md` they form 5 columns.
- Collapsible tables: the WAI-ARIA disclosure pattern, an `h2` that contains a `<button aria-expanded aria-controls>`. This replaces the planned `<details>`/`<summary>`, because some screen readers flatten a heading placed inside `<summary>` and drop it from the heading list. The button shows the heading, a one-line summary, and a chevron that rotates (motion-safe only). A closed body uses `hidden`, so it stays in the DOM.
  - Splits: open by default. The summary reads "6.42 km · fastest 7:02 /km".
  - Run and walk segments: closed by default. The summary reads "24 segments · 72% running by time".
  - Laps: closed by default. The summary reads "7 laps".
- Spacing follows the brief: 24 px between sections on phones and 32 px on desktop.
- The loading skeleton is updated to the same shape.

**List page (`src/app/(app)/activities/`)**

- Row stats move to a fixed grid (2 columns on phones, 4 from `sm`) so values line up between runs.

## Non-goals

- No new colours, fonts or brand changes.
- No changes to the data, the analysis engine or the coach panel's content.
- The open or closed state of a table is not saved between visits.

## Tests

- A unit test for the collapsible section: default open and closed states, the summary text, and the heading inside the summary.
- Page tests for which tables start open and for the summary lines.
- The existing axe tests still pass.
- format:check, lint, typecheck, test and build all pass.

## Builder's calls

- A button inside the heading rather than `<details>` (see above).
- Which tables start open.
- The wording of the summary lines.
- The zone list on phones.
