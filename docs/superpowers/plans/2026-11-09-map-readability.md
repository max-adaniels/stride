# Map Readability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a run that loops over the same ground readable on the route map: colour the line by time, show direction arrows, and let a click on a split row highlight that kilometre.

**Architecture:** The server builds the map data once (`buildRouteMapData`); each line feature carries a colour per mode plus its kilometre number, and the data carries contiguous line runs for arrows and a bounding box per kilometre. The client `RouteMap` adds one arrow layer and restyles the existing line layer when the colour mode or the selected kilometre changes. A selected kilometre lives next to the hover state in `hover-context.tsx`, so the Splits table (outside the map) can set it.

**Tech Stack:** Next.js 15, React 19, MapLibre GL JS 6 (ES module), Vitest + Testing Library (MapLibre is mocked in tests).

**Spec:** the owner's request in chat (options 1, 2, 3), `docs/04-design-brief.md`, `docs/superpowers/plans/2026-11-08-phase-3-activity-views-and-map.md`

## Global Constraints

- TDD: write the failing test, run it and see it fail, then implement. Show the commands and output.
- Surgical changes only; do not refactor unrelated code. No new dependencies.
- Do NOT run `git commit`, `git add` or `git push`. The owner approves commits.
- Write and edit files with the Write and Edit tools. Never use shell heredocs or patch scripts for files containing backslashes, quotes or escapes.
- Respect each file's existing line endings; never convert a whole file.
- Windows: PowerShell/Git Bash; use `npx vitest run <paths>`.
- Before reporting done run: `npx prettier --write <changed files>`, `npm run lint`, `npm run typecheck`, and the relevant `npx vitest run` paths. Report the exact output.
- Design brief: teal/warm off-white; tap targets at least 44 x 44 px; colour is never the only signal (legend text, button labels); visible focus ring (3 px primary, 2 px offset); respect reduced motion; one primary action per screen.
- Progress ramp (start to finish): `#E0A21B` (amber) to `#0B6E69` (teal) to `#2B2A6B` (indigo), linear in RGB between three stops. It is distinct from the pace ramp (blue to red) and the zone colours.
- Arrow image: white fill with a dark `#16191D` outline so it reads on light and dark basemaps.
- MapLibre 6 facts (verified in docs): `map.addImage(id, { width, height, data })` takes RGBA bytes in a `Uint8Array`/`Uint8ClampedArray`; symbol layers use `icon-overlap: "always"` (not `icon-allow-overlap`); `map.setLayoutProperty(layer, "visibility", "visible" | "none")`; `map.setPaintProperty(layer, "line-opacity", expression)`.
- Existing facts: `ColourMode` lives in `src/lib/map/colour-route.ts`; `RouteMapData` and `buildRouteMapData` in `src/lib/map/route-data.ts`; the component in `src/app/(app)/activities/[id]/route-map.tsx`; controls in `map-controls.tsx`; hover state in `hover-context.tsx`; the page `src/app/(app)/activities/[id]/page.tsx` renders `SplitsTable` (a server component in `splits-table.tsx`). The route-map test mocks `maplibre-gl` with `FakeMap` and `FakeMarker` in `route-map.test.tsx`.

## Review Focus

- A run whose stream has gaps (null positions) or no distance: no crash, no arrows across a gap, `km` falls back to 0 and is never selectable.
- A run with a short final split (under 1 km): its split row selects the matching partial kilometre.
- Selecting the same row twice clears the selection; selecting a kilometre with no map data does nothing.
- Dark mode (the map is rebuilt when the theme changes): the selection, colour mode and arrow toggle must survive the rebuild.
- Keyboard: the split-row button and the "Show whole route" button work with Enter/Space and have visible focus.

---

### Task 1: Progress colouring and per-feature kilometre data

**Files:**

- Modify: `src/lib/map/colour-route.ts`, `src/lib/map/route-data.ts`, `src/app/(app)/activities/[id]/map-controls.tsx`
- Test: `src/lib/map/colour-route.test.ts`, `src/lib/map/route-data.test.ts`, `src/app/(app)/activities/[id]/map-controls.test.tsx`

**Interfaces:**

- Produces:
  - `ColourMode = "plain" | "pace" | "hr" | "time"`.
  - `PROGRESS_STOPS: readonly [string, string, string]` and `progressColour(fraction: number): string` (clamps to 0..1; returns uppercase `#RRGGBB`; `progressColour(0)` is `#E0A21B`, `progressColour(0.5)` is `#0B6E69`, `progressColour(1)` is `#2B2A6B`).
  - `colourRoute(stream, "time", zones)` colours each pair by `(t[i+1] - t[0]) / (t[last] - t[0])`; zero total time gives fraction 0.
  - `RouteMapFeature.properties` becomes `{ plain: string; pace: string; hr: string; time: string; km: number }`; `km = Math.floor(distM / 1000) + 1` using `stream.dist[i + 1]`, or `0` when that distance is null.
  - `RouteMapData` gains `kmBounds: Record<number, [[number, number], [number, number]]>` (bounding box `[[minLng, minLat], [maxLng, maxLat]]` of each km's features; no entry for km 0) and `lines: [number, number][][]` (contiguous runs of fixes of at least 2 points, in order, breaking at any pair that `colourRoute` skipped).
  - `MapControls` props gain nothing in this task; its radio list gains `{ mode: "time", label: "Over time" }` after "Heart rate", and the legend for `time` is a gradient bar (built from `PROGRESS_STOPS`) with the text "Start" on the left and "Finish" on the right.

- [ ] **Step 1: Write failing tests**
  - `progressColour(0)`, `(0.5)`, `(1)` equal the three stops; `progressColour(-1)` equals the start and `progressColour(2)` the end; `progressColour(0.25)` is a valid hex between the first two stops.
  - `colourRoute(stream, "time", null)` on a 6-sample stream: first feature colour equals `progressColour` of its fraction (near the start colour), last feature equals the end colour `#2B2A6B`.
  - `buildRouteMapData` features have `properties.time` (hex) and `properties.km` (1 for the first kilometre, 2 after 1,000 m); a feature whose `dist[i+1]` is null has `km` 0.
  - `kmBounds[1]` encloses all km-1 feature coordinates and has no key `0`; `lines` has one run for a clean stream and two runs when a coordinate in the middle is null, each run with at least 2 points.
  - `MapControls`: a radio named "Over time" exists; with `mode="time"` the texts "Start" and "Finish" show and "Slower" does not.
- [ ] **Step 2: Run** `npx vitest run src/lib/map "src/app/(app)/activities/[id]/map-controls.test.tsx"`. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above. Reuse the existing pair-building loop in `colourRoute`; add a small exported helper if `route-data.ts` needs the pair indexes.
- [ ] **Step 4: Run again.** Expected: PASS, plus `npm run typecheck` clean.

### Task 2: Direction arrows

**Files:**

- Create: `src/lib/map/arrow-image.ts`
- Modify: `src/app/(app)/activities/[id]/route-map.tsx`, `map-controls.tsx`
- Test: `src/lib/map/arrow-image.test.ts`, `route-map.test.tsx`, `map-controls.test.tsx`

**Interfaces:**

- Consumes: `RouteMapData.lines` (Task 1).
- Produces:
  - `createArrowImage(size?: number): { width: number; height: number; data: Uint8Array }` (default size 32; RGBA; transparent background; a pointing-right arrowhead in white with a 1 to 2 px `#16191D` outline; pure function, no canvas).
  - Map layers: source `"route-arrows"` (a `MultiLineString` feature built from `data.lines`) and layer `"route-arrows"` (`type: "symbol"`, layout `symbol-placement: "line"`, `symbol-spacing: 96`, `icon-image: "route-arrow"`, `icon-size: 0.5`, `icon-rotation-alignment: "map"`, `icon-overlap: "always"`), added after `route-line`.
  - `MapControls` props gain `arrows: boolean` and `onArrowsChange(on: boolean): void`; a labelled checkbox "Show direction arrows" (44 px tall hit area) after the radio group.
  - `RouteMap` keeps `arrows` in state (default `true`) and calls `setLayoutProperty("route-arrows", "visibility", ...)`; the value survives a map rebuild because it is read from a ref when the layers are added.

- [ ] **Step 1: Write failing tests**
  - `createArrowImage()` has `data.length === width * height * 4`; the corner pixel's alpha is 0; some pixel is opaque white and some is opaque `#16191D`.
  - `route-map.test.tsx` (extend `FakeMap` with `addImage` and `setLayoutProperty` recorders): after load, `addImage` was called once with id `"route-arrow"`; layers are `["route-line-casing", "route-line", "route-arrows"]`; unchecking "Show direction arrows" calls `setLayoutProperty("route-arrows", "visibility", "none")` and re-checking gives `"visible"`; the map is not re-created.
  - `MapControls`: the checkbox is labelled "Show direction arrows", checked when `arrows` is true, and calls `onArrowsChange(false)` when clicked.
  - A route with `lines: []` adds no arrow layer and does not throw.
- [ ] **Step 2: Run** the three test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Existing `route-map.test.tsx` expectations on the layer list must be updated, not weakened.
- [ ] **Step 4: Run again.** Expected: PASS, plus typecheck and lint clean.

### Task 3: Click a split row to highlight that kilometre

**Files:**

- Modify: `src/app/(app)/activities/[id]/hover-context.tsx`, `splits-table.tsx`, `page.tsx`, `route-map.tsx`, `map-controls.tsx`
- Create: `src/app/(app)/activities/[id]/split-select-button.tsx`
- Test: `hover-context.test.tsx`, `detail-parts.test.tsx` (SplitsTable), `route-map.test.tsx`, `map-controls.test.tsx`, `page.test.tsx`, `split-select-button.test.tsx`

**Interfaces:**

- Consumes: `kmBounds` and `properties.km` (Task 1), the layer ids from Task 2.
- Produces:
  - `useHover()` gains `selectedKm: number | null` and `setSelectedKm(km: number | null): void`. Outside a provider the defaults are `null` and a no-op, as for hover.
  - `<SplitSelectButton km={number} label={string}>` (client component): a `<button type="button" aria-pressed={selectedKm === km}>` showing `label`, min 44 x 44 px, visible focus; clicking sets `selectedKm` to `km`, or to `null` when it is already selected. `SplitsTable` renders it in the first cell with `km = split_index`; the Fastest/Slowest tags stay as text beside it. Rows keep working without a provider.
  - `page.tsx`: `HoverProvider` wraps the whole page content (header excluded is fine) so the table and the map share it.
  - `RouteMap` with `selectedKm`: `setPaintProperty("route-line", "line-opacity", ["case", ["==", ["get", "km"], selectedKm], 1, 0.15])`, the same for `route-line-casing`, and `route-arrows` gets `icon-opacity` with the same expression; `fitBounds(data.kmBounds[selectedKm], { padding: 48 })`. When cleared: opacity back to `1` and `fitBounds(data.bounds, { padding: 32 })`. A selected km with no `kmBounds` entry is ignored. The selection is re-applied after a map rebuild.
  - `MapControls` gains optional `selectedKm: number | null` and `onClearSelection(): void`; when a km is selected it shows a chip "Showing km {n} only" with a "Show whole route" button (44 px) in an `aria-live="polite"` region.

- [ ] **Step 1: Write failing tests**
  - `hover-context`: `selectedKm` starts null and updates; no-provider default.
  - `SplitsTable`: each row has a button named with its km label; clicking it inside a provider sets the selection (render a probe child); `aria-pressed` is true for the selected row only; clicking twice clears.
  - A short last split (distance 380 m, `split_index` 6) still renders a button that selects km 6.
  - `route-map.test.tsx`: after selecting km 2 via a test probe or provider, `setPaintProperty` receives `["case", ["==", ["get", "km"], 2], 1, 0.15]` for `route-line`, and `fitBounds` is called with `data.kmBounds[2]`; clearing restores opacity `1` and fits `data.bounds`; selecting km 99 (no bounds) changes nothing.
  - `MapControls`: the chip text "Showing km 2 only" and a "Show whole route" button appear only when `selectedKm` is set; the button calls `onClearSelection`.
  - `page.test.tsx`: the Splits buttons render on the detail page.
- [ ] **Step 2: Run** the touched test files. Expected: FAIL.
- [ ] **Step 3: Implement.** Keep `SplitsTable` a server component; only the button is a client component.
- [ ] **Step 4: Run again.** Expected: PASS.

### Task 4: Verify, review and document (controller)

- [ ] Full suite: `npm run format:check && npm run lint && npm run typecheck && npm test && npm run build`.
- [ ] Real-browser check with the scratch harness (`maptest`): screenshot "Over time" mode with arrows, and a selected kilometre.
- [ ] Reviewer agent on the diff; code-review skill; fix findings test-first.
- [ ] Update `docs/completion.md` and the Obsidian notes. No commit or push without the owner's approval.

## Self-review notes

- Spec coverage: option 1 is Task 1, option 2 is Task 2, option 3 is Task 3; options 4 and 5 were not requested.
- Type consistency: `ColourMode` property names (`plain`, `pace`, `hr`, `time`) match `RouteMapFeature.properties` keys, which is how `["get", mode]` works; `km` is a number in properties and the key type of `kmBounds`.
- The thin-line and smaller-marker options (4, 5) are deliberately out of scope.
