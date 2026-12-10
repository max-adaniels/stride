# Phase 3: Activity Views and Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can browse imported runs at `/activities`, open one at `/activities/[id]` to see stats, splits, laps, zone bar, linked charts and a route map, and edit basic details.

**Architecture:** Server components load data with the user-session Supabase client (RLS applies). Pure helpers (formatting, LTTB downsampling, series building, route colouring, filter parsing) live in `src/lib` and carry the unit tests. Charts (Recharts) and the map (MapLibre) are client components that share one hover cursor through a small React context.

**Tech Stack:** Next.js 15 App Router, Supabase (`@supabase/ssr`), Recharts, `maplibre-gl`, Zod, Vitest + Testing Library, `vitest-axe`.

**Spec:** `docs/06-implementation-plan.md` (Phase 3), `docs/01-product-requirements.md` (F6, F7, F8, F14 edit part), `docs/03-app-flow.md` (/activities, /activities/[id], /activities/[id]/edit), `docs/04-design-brief.md`, `docs/02-technical-requirements.md` (sections 7, 8)

## Global Constraints

- Formats: pace `5:42 /km`; time `1:02:15` or `42:10`; distance `8.43 km` (two decimals); heart rate `152 bpm`; cadence `168 spm`; date `Sat 7 Nov 2026, 18:35` shown in the run's own local time (`started_at` plus `utc_offset_min`). All numbers use the `.tnum` class.
- List loads 30 at a time with "load more"; list queries never select `activity_streams`.
- Streams are loaded only on the detail page. Charts downsample to about 600 points with LTTB. The page must stay interactive for a 3-hour run (up to 21,600 samples).
- Heart-rate zone colours: Z1 #9AA5B1, Z2 #3C8DBC, Z3 #3E9B6B, Z4 #E0A21B, Z5 #C8442E, always labelled "Z1" to "Z5" with bpm ranges. Pace ramp: 5 steps from slow #2A5DA8 to fast #C8442E. Default route line: `primary`, 4 px with a 2 px white casing.
- Chart rules: 2 px lines, no gradients, gridlines `border`, axis text 12 px `muted`, zone bands at 12 percent opacity, one shared hover cursor across all charts of a run, walking segments shaded `surface-2` with a legend line explaining it. Each chart has an accessible name and a visually hidden text summary (for example "Pace ranged from 5:10 to 6:05 per km; slowest in km 7").
- Map: MapLibre with MapTiler "Streets light" (light mode) and a dark basemap (dark mode); controls bottom right; attribution always visible; 320 px high on phone, 440 px on desktop; no-GPS activities show "No route recorded", never an empty map. OpenStreetMap raster tiles are used only when `NEXT_PUBLIC_MAPTILER_KEY` is empty (local development).
- Information carried by colour also has a text or icon equivalent. Tap targets at least 44 x 44 px. Minimum viewport 360 px, no horizontal page scroll (tables scroll inside their own container with the first column sticky).
- Verdict badge: `activities.verdict` is null until Phase 4, so render the badge only when it is set. No findings, comparison or AI blocks in this phase.
- Privacy zones are Phase 7: thumbnails and map show the full route for now.
- Pace values come from timestamps and speed, never from counting samples (recording interval is 1 to 14 s).

## Review Focus

- Activity with no GPS (treadmill) and a manual activity (no stream at all): detail page renders stats and an explanatory state, no crash, no empty map or chart frames.
- Stream with null gaps (null `spd`, `hr`, `lat`) and stationary samples (speed 0): pace chart skips them instead of drawing infinity or spikes; map line splits at gaps.
- Run/walk activity: walking segments shaded on charts, segments table shown, pace chart y-axis not stretched by walking.
- `/activities/<not-a-uuid>` and a valid uuid belonging to nobody: both show the "not found" state, not a 500.
- Filters: a start date after the end date, a minimum distance above the maximum, non-numeric query values, and `%`/`,` characters in search text must not error or inject into the query.

---

### Task 1: Formatting helpers

**Files:**

- Create: `src/lib/format.ts`
- Test: `src/lib/format.test.ts`

**Interfaces:**

- Produces: `formatPace(secPerKm: number | null): string` (`"5:42 /km"`, `"–"` when null or not finite), `formatDuration(seconds: number): string` (`"42:10"` or `"1:02:15"`), `formatDistanceKm(metres: number): string` (`"8.43 km"`), `formatHr(bpm: number | null): string`, `formatCadence(spm: number | null): string`, `formatLocalDateTime(startedAtIso: string, utcOffsetMin: number | null, fallbackTimeZone?: string): string` (`"Sat 7 Nov 2026, 18:35"`), `paceFromSpeed(mps: number | null): number | null` (null when speed under 0.5 m/s).

- [ ] **Step 1: Write failing tests** with these assertions: `formatPace(342)` is `"5:42 /km"`; `formatPace(359.6)` is `"6:00 /km"` (rounds up across the minute); `formatPace(null)` and `formatPace(Infinity)` are `"–"`; `formatDuration(2530)` is `"42:10"`; `formatDuration(3735)` is `"1:02:15"`; `formatDistanceKm(8430)` is `"8.43 km"`; `formatLocalDateTime("2026-11-07T16:35:00Z", 120)` is `"Sat 7 Nov 2026, 18:35"`; with a null offset it falls back to the time zone argument (default `Africa/Johannesburg`); `paceFromSpeed(3)` is about 333.3; `paceFromSpeed(0.2)` and `paceFromSpeed(null)` are null.
- [ ] **Step 2: Run** `npx vitest run src/lib/format.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the functions in `src/lib/format.ts`; use `Intl.DateTimeFormat` with `timeZone: "UTC"` on the offset-shifted instant for the offset case.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(format): pace, duration, distance and local date formatting`.

### Task 2: Chart data helpers (LTTB, series, summaries)

**Files:**

- Create: `src/lib/charts/lttb.ts`, `src/lib/charts/series.ts`, `src/lib/charts/summary.ts`
- Test: `src/lib/charts/lttb.test.ts`, `src/lib/charts/series.test.ts`, `src/lib/charts/summary.test.ts`

**Interfaces:**

- Consumes: `Stream` from `src/lib/activity/types.ts`; `paceFromSpeed`, `formatPace` (Task 1).
- Produces:
  - `lttb<T extends { x: number; y: number | null }>(points: T[], target: number): T[]` (keeps first and last; null-y points are not selected but break the series; returns input unchanged when length is at most `target`).
  - `type ChartPoint = { distM: number; t: number; pace: number | null; hr: number | null; alt: number | null; cad: number | null; lat: number | null; lng: number | null }`
  - `buildChartPoints(stream: Stream, target?: number): ChartPoint[]` (default target 600; x is cumulative distance; uses `paceFromSpeed`; points with no distance are dropped).
  - `type ChartMetric = "pace" | "hr" | "alt" | "cad"`
  - `describeSeries(points: ChartPoint[], metric: ChartMetric, label: string): string` (returns the hidden summary text, for example `"Pace ranged from 5:10 to 6:05 per km; slowest at km 7.2"`; returns `"No <label> data recorded"` when empty).
  - `walkingRanges(segments: {kind: string; startOffsetS: number; durationS: number}[], points: ChartPoint[]): { x1: number; x2: number }[]` (distance ranges to shade, from walk segments only).

- [ ] **Step 1: Write failing tests:** (a) `lttb` of 10,000 points to 600 returns exactly 600, first and last preserved, and a single sharp spike in the input is still present in the output; (b) input shorter than target is returned as-is; (c) a null-y point is never selected; (d) `buildChartPoints` on a stream of 21,600 samples returns at most 600 points, pace is null where `spd` is null or under 0.5 m/s, and no point has `pace` of `Infinity` or `NaN`; (e) `describeSeries` returns the exact sentence above for a fixture where km 7 is slowest, and the "No ... data recorded" text for an all-null series; (f) `walkingRanges` returns one range per walk segment, converted from time offsets to distance via the stream.
- [ ] **Step 2: Run** `npx vitest run src/lib/charts`. Expected: FAIL.
- [ ] **Step 3: Implement** the functions. LTTB per the standard algorithm (largest triangle area, buckets of equal count); map time offsets to distance by interpolation on the points (reuse `distancePoints`/`timeAtDistance` ideas from `src/lib/activity/streams.ts` rather than copying).
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(charts): LTTB downsampling, chart series and text summaries`.

### Task 3: Route helpers (thumbnail points and map colouring)

**Files:**

- Create: `src/lib/map/route-thumb.ts`, `src/lib/map/colour-route.ts`, `src/lib/map/style.ts`
- Test: matching `*.test.ts` files

**Interfaces:**

- Consumes: `Stream`, `Zone` from `src/lib/hr-zones.ts`, `LineString` from `src/lib/activity/route.ts`.
- Produces:
  - `routeThumbPath(route: unknown, width = 96, height = 64, pad = 4): string | null` (an SVG `points` string; null when the value is not a LineString with at least 2 coordinates; aspect ratio preserved, longitude scaled by cos(lat)).
  - `type ColourMode = "plain" | "pace" | "hr"`
  - `colourRoute(stream: Stream, mode: ColourMode, zones: Zone[] | null): GeoJSON.FeatureCollection<GeoJSON.LineString, { colour: string; idx: number }>` (one feature per consecutive pair of fixed points; pace mode buckets pace into the 5-step ramp by quintiles of the run's own pace; hr mode uses zone colours; plain uses `#0B6E69`; pairs with a null coordinate are skipped so the line breaks at gaps).
  - `kmMarkers(stream: Stream): { km: number; lat: number; lng: number }[]` (one per whole kilometre, interpolated by distance).
  - `mapStyle(opts: { key: string | undefined; dark: boolean }): string | maplibregl.StyleSpecification` (MapTiler style URL when a key is given, else an inline OSM raster style).

- [ ] **Step 1: Write failing tests:** `routeThumbPath` returns null for `null`, `{}` and a one-point line; for a two-point east-west line the path fits inside the 96 x 64 box minus padding; `colourRoute` with a null `lat` in the middle of a 5-point stream yields features that never join across the gap; in hr mode a sample of 150 bpm with zones `[{Z3: 140-159}]` gets the Z3 colour `#3E9B6B`; `kmMarkers` on a 2,500 m stream returns km 1 and 2 only; `mapStyle({key: undefined, dark: false})` returns an object with a raster source and no MapTiler URL; with a key it returns a string containing the key.
- [ ] **Step 2: Run** `npx vitest run src/lib/map`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(map): thumbnail path, route colouring, km markers, style`.

### Task 4: Activities list data and filters

**Files:**

- Create: `src/lib/activities/filters.ts`, `src/lib/activities/list.ts`, `scripts/seed-activities.ts`
- Test: `src/lib/activities/filters.test.ts`, `src/lib/activities/list.test.ts`

**Interfaces:**

- Produces:
  - `type ActivityFilters = { q?: string; from?: string; to?: string; runType?: RunType; minKm?: number; maxKm?: number; source?: "file" | "manual"; limit: number }` where `RunType` is the database enum.
  - `parseFilters(params: Record<string, string | string[] | undefined>): ActivityFilters` (never throws; invalid values are dropped; `limit` defaults to 30, steps of 30, capped at 300; swaps `from`/`to` and `minKm`/`maxKm` when reversed; `source=file` means `fit`, `gpx` or `tcx`).
  - `buildListQuery(supabase, filters)` and `listActivities(supabase, filters): Promise<{ rows: ActivityListRow[]; hasMore: boolean }>` fetching `limit + 1` rows newest first, selecting only the columns in `ActivityListRow` (`id, name, started_at, utc_offset_min, run_type, distance_m, moving_s, avg_pace_s_per_km, avg_hr, verdict, route_geojson, source, has_gps`), never `activity_streams`.
  - `escapeLike(text: string): string` escaping `%`, `_`, `\` and removing commas and parentheses used by PostgREST `or()` syntax.

- [ ] **Step 1: Write failing tests:** `parseFilters({})` gives `limit: 30`; `parseFilters({ limit: "9999" }).limit` is 300; `{ minKm: "10", maxKm: "5" }` becomes min 5, max 10; `{ from: "2026-12-01", to: "2026-11-01" }` is swapped; `{ minKm: "abc" }` drops the value; `{ runType: "bogus" }` drops it; `escapeLike("50%_a,b)")` contains no unescaped `%`, `_`, `,` or `)`; `listActivities` with a fake Supabase builder records that the select string does not contain `streams` and that `.limit` was called with `limit + 1`, and `hasMore` is true when `limit + 1` rows come back.
- [ ] **Step 2: Run** `npx vitest run src/lib/activities`. Expected: FAIL.
- [ ] **Step 3: Implement.** Search applies `ilike` on `name` and `notes` through one `or(...)` using `escapeLike`. Date filters use UTC day edges: `started_at >= from T00:00:00Z` and `< (to + 1 day) T00:00:00Z` (record as a ruling: off by at most the local offset).
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Seed script** `scripts/seed-activities.ts`: inserts 1,000 fake activities (distance 3 to 21 km, random run types, a simple circular route) for the signed-in owner id passed as `--user`, using the service-role client from `src/lib/supabase/admin.ts`, tagged `name` prefix `SEED ` so a `--clear` flag can delete them. Never run against production without the owner's say-so.
- [ ] **Step 6: Commit:** `feat(activities): list filters and query`.

### Task 5: Activities list page and row UI

**Files:**

- Create: `src/app/(app)/activities/activity-row.tsx`, `src/app/(app)/activities/route-thumb.tsx`, `src/app/(app)/activities/filters-form.tsx`
- Modify: `src/app/(app)/activities/page.tsx`
- Test: `src/app/(app)/activities/activity-row.test.tsx`, `src/app/(app)/activities/filters-form.test.tsx`, `src/app/(app)/activities/page.test.tsx`

**Interfaces:**

- Consumes: Tasks 1, 3, 4. `ActivityListRow`, `parseFilters`, `listActivities`, `routeThumbPath`, format helpers.
- Produces: `<ActivityRow row={ActivityListRow} />` (a link to `/activities/[id]`, min height 44 px, shows thumbnail or a "no route" placeholder icon, name, local date, distance, time, pace, average heart rate, run type, verdict badge only when set, "manual" tag for manual source); `<FiltersForm initial={ActivityFilters} />` (a plain GET form with labelled inputs for search, date range, run type, distance range, source, and a "Clear filters" link; no client JS required); `/activities` page with "Add run" and "Import" buttons, states: empty (no activities at all, links to Import), no results (offers Clear filters), error (retry link), and a "Load more" link that increases `limit` by 30 while preserving the other params. Add `loading.tsx` with a skeleton list.

- [ ] **Step 1: Write failing tests:** `ActivityRow` renders `"8.43 km"`, `"5:42 /km"`, `"152 bpm"`, a link with `href="/activities/<id>"`, no verdict badge when `verdict` is null and a text-labelled badge when it is `"solid"`, and `"manual"` for manual rows; `FiltersForm` renders labelled fields and a Clear link to `/activities`; the page test (mock `listActivities`) shows the empty state with an Import link when there are no rows and no filters, "No runs match these filters" with a Clear link when filtered, and a "Load more" link whose `href` contains `limit=60` when `hasMore` is true and `limit` is 30.
- [ ] **Step 2: Run** `npx vitest run "src/app/(app)/activities"`. Expected: FAIL.
- [ ] **Step 3: Implement** following `docs/04-design-brief.md` (card style, 44 px targets, verdict badge pill 28 px with icon and text). Use the `ui-ux-pro-max` and `frontend-design` skills for layout polish. Server component reads `searchParams` (awaited in Next 15).
- [ ] **Step 4: Run again.** Expected: PASS; also `npm run lint` and `npm run typecheck`.
- [ ] **Step 5: Commit:** `feat(activities): list page with filters, thumbnails and load more`.

### Task 6: Activity detail data loader and stats

**Files:**

- Create: `src/lib/activities/detail.ts`, `src/app/(app)/activities/[id]/stat-tile.tsx`, `splits-table.tsx`, `laps-table.tsx`, `segments-table.tsx`, `zone-bar.tsx`, `not-found-state.tsx`
- Modify: `src/app/(app)/activities/[id]/page.tsx`
- Test: `src/lib/activities/detail.test.ts`, component tests beside each component, `page.test.tsx`

**Interfaces:**

- Consumes: Tasks 1 and 3 helpers; `computeZones`, `resolveMaxHr` (`src/lib/hr-zones.ts`, `src/lib/profile.ts`).
- Produces:
  - `isUuid(id: string): boolean`.
  - `getActivityDetail(supabase, id: string): Promise<ActivityDetail | null>` returning `{ activity, laps, segments, splits, stream: Stream | null, profile }` (null when the id is not a uuid or no row is visible; stream loaded here only).
  - `zonesForActivity(profile, activity): Zone[] | null` (method order as in `docs/completion.md`: profile reserve method, then the activity's watch bounds if stored on the profile, then profile max).
  - `<StatTile label value unit delta? />`, `<SplitsTable splits />` (fastest row tagged "Fastest", slowest tagged "Slowest", text tags not colour only; numeric columns right-aligned; sticky header and first column), `<LapsTable laps />`, `<SegmentsTable segments />` (only rendered when `is_run_walk`), `<ZoneBar seconds={number[]} zones={Zone[] | null} />` (five stacked segments each labelled `Z1` to `Z5` with bpm range and time; hidden when `hr_zone_seconds` is null).

- [ ] **Step 1: Write failing tests:** `isUuid("abc")` false, a real uuid true; `getActivityDetail` returns null for a non-uuid without calling Supabase, and for a query returning no row; `SplitsTable` tags exactly one fastest and one slowest row, ignoring a partial last split under 500 m when choosing them; `ZoneBar` shows `Z1`..`Z5` labels and does not render when seconds is null; page test: not-found state with a link to Activities for a null result; a manual activity (source `manual`, no stream) shows headline stats and the text "Manual run: no map or charts" and no splits table; a treadmill activity (`has_gps` false, stream present) shows charts section but "No route recorded" in place of the map.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Page order per `docs/03-app-flow.md`: header (name, local date, run type, verdict badge if set, Edit button), headline stats (distance, moving time, average pace, average and max heart rate, cadence, ascent and descent labelled "approximate", calories if present), then placeholders for map and charts (filled in Tasks 7 and 8), zone bar, segments table, splits table, laps table. Desktop uses two columns (map and charts left, 8 columns; right column reserved for later coaching panels and left empty for now); phone is one column. `loading.tsx` skeleton.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(activity): detail page stats, splits, laps, segments and zone bar`.

### Task 7: Charts with a shared hover cursor

**Files:**

- Modify: `package.json` (add `recharts`)
- Create: `src/app/(app)/activities/[id]/hover-context.tsx`, `run-charts.tsx`, `metric-chart.tsx`
- Modify: `src/app/(app)/activities/[id]/page.tsx`
- Test: `hover-context.test.tsx`, `metric-chart.test.tsx`

**Interfaces:**

- Consumes: Task 2 (`buildChartPoints`, `describeSeries`, `walkingRanges`, `ChartPoint`, `ChartMetric`), Task 6 (`ActivityDetail`, zones).
- Produces:
  - `<HoverProvider>` and `useHover(): { hoverDistM: number | null; setHoverDistM(d: number | null): void }` (shared by charts and the map).
  - `<MetricChart metric points walking zones? label unit />` (Recharts `LineChart`, 2 px line, `connectNulls={false}`, axis text 12 px `muted`; pace axis reversed so faster is up; heart-rate chart draws zone bands at 12 percent opacity when `zones` is given; walking ranges drawn as `ReferenceArea` filled `surface-2` plus a legend line "Shaded: walking"; has `role="img"`, an `aria-label`, and a visually hidden paragraph from `describeSeries`; hovering sets `hoverDistM`, leaving clears it).
  - `<RunCharts detail />` rendering four charts (pace, heart rate, elevation labelled "approximate", cadence), skipping any metric with no data and showing a single "No chart data recorded" line when none have any, one chart per row.

- [ ] **Step 1: Write failing tests:** `useHover` starts null and updates; `MetricChart` renders an element with `role="img"` whose accessible name contains the label and a hidden text matching `describeSeries`; an all-null metric renders "No heart rate data recorded" instead of an empty frame; run/walk input renders the "Shaded: walking" legend text, a non-run/walk input does not; pace chart with a stationary (null pace) middle sample does not throw. (Recharts needs a `ResizeObserver` stub in `vitest.setup.ts`; add it if missing.)
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Install with `npm i recharts`; check the installed major version's docs with context7 before writing chart props. Charts fill container width; minimum width 0 so 360 px works; height 200 px phone, 240 px desktop.
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(activity): linked charts with shared hover cursor`.

### Task 8: Route map

**Files:**

- Modify: `package.json` (add `maplibre-gl`), `.env.example` (already lists `NEXT_PUBLIC_MAPTILER_KEY`), `docs/completion.md`
- Create: `src/app/(app)/activities/[id]/route-map.tsx`, `map-controls.tsx`
- Modify: `src/app/(app)/activities/[id]/page.tsx`
- Test: `route-map.test.tsx` (map library mocked), `map-controls.test.tsx`

**Interfaces:**

- Consumes: Task 3 (`colourRoute`, `kmMarkers`, `mapStyle`, `ColourMode`), Task 7 (`useHover`), `ChartPoint` lat/lng for the hover marker.
- Produces: `<RouteMap stream zones />` (dynamic import with `ssr: false` and a skeleton fallback; fits bounds on load with padding; navigation control and attribution bottom right; start (green) and finish (flag) markers with text labels in an accessible list; km markers as small numbered circles; the colour line source updated when the mode changes; a hover marker moved to the point nearest `hoverDistM`; hovering the line sets `hoverDistM` to the nearest sample's distance; follows the site theme (dark basemap in dark mode); `aria-label` "Route map: start, finish, {distance}" plus a visible legend). `<MapControls mode onModeChange />` is a radio group "Plain / Pace / Heart rate" with a legend for the active mode (pace: slow to fast ramp with text ends "Slower" and "Faster"; heart rate: Z1 to Z5 swatches with labels). Heart-rate mode is disabled with a short explanation when the stream has no heart rate.

- [ ] **Step 1: Write failing tests (maplibre-gl mocked):** `RouteMap` for a stream with no coordinates renders "No route recorded" and never constructs a map; for a valid stream constructs the map once, fits bounds, and adds one source and one line layer; switching mode updates the source data without re-creating the map; unmounting calls `map.remove()`; `MapControls` is a labelled radio group, heart-rate option disabled when told there is no heart rate, and legend text changes with the mode.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `npm i maplibre-gl`; import its CSS in the client component; check current docs with context7 first. The `NEXT_PUBLIC_MAPTILER_KEY` is read on the client; the owner restricts it to the production domain in the MapTiler dashboard.
- [ ] **Step 4: Run again.** Expected: PASS; `npm run build` passes.
- [ ] **Step 5: Owner prerequisite** (record in `docs/completion.md`): create a free MapTiler account, create a key, restrict it to `https://stride-vert-psi.vercel.app` and `http://localhost:3000`, add it as `NEXT_PUBLIC_MAPTILER_KEY` in Vercel (Production and Preview) and in `.env.local`. Without it the map falls back to OpenStreetMap tiles.
- [ ] **Step 6: Commit:** `feat(activity): route map with pace and heart-rate colouring and chart sync`.

### Task 9: Edit page basics

**Files:**

- Create: `src/lib/activities/edit.ts`, `src/app/(app)/activities/[id]/edit/actions.ts`, `edit-form.tsx`
- Modify: `src/app/(app)/activities/[id]/edit/page.tsx`
- Test: `src/lib/activities/edit.test.ts`, `actions.test.ts`, `edit-form.test.tsx`

**Interfaces:**

- Consumes: `isUuid`, `getActivityDetail` (Task 6); `FormState` pattern from `src/app/(app)/activities/new/actions.ts`; `manualRunSchema` for manual-activity fields.
- Produces: `editSchema` (Zod): `name` 1 to 120 characters trimmed, `run_type` enum or empty, `perceived_effort` integer 1 to 10 or empty, `notes` up to 2,000 characters or empty; `saveActivityEdit(id: string, prev: FormState, formData: FormData): Promise<FormState>` (server action using the user-session client so RLS applies; redirects to `/activities/[id]` on success; keeps entered values on error); edit page with fields name, run type, perceived effort, notes, no "changing run type re-runs the analysis" note yet (analysis arrives in Phase 4), Save (single primary button) and Cancel; manual activities show their extra F5 fields (date and time, distance, duration, average and maximum heart rate, cadence, ascent) validated with `manualRunSchema`; file-imported activities do not allow editing measured numbers.

- [ ] **Step 1: Write failing tests:** `editSchema` rejects an empty name, effort 0 and 11, and a 2,001-character note; accepts blank run type and effort; `saveActivityEdit` returns field errors without touching Supabase when invalid; with a signed-out user returns the "Not signed in" form error; with a valid payload calls `update` on `activities` filtered by id only (RLS scopes the owner), then redirects; the form keeps typed values after an error and shows errors linked by `aria-describedby`; a file-imported activity renders no distance or duration inputs; a non-uuid id shows the not-found state.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Reuse the visual spec of the Add run form (44 px inputs, labels above, Save primary).
- [ ] **Step 4: Run again.** Expected: PASS.
- [ ] **Step 5: Commit:** `feat(activity): edit page for name, run type, effort and notes`.

### Task 10: Accessibility, performance and end-to-end checks

**Files:**

- Modify: `package.json` (add `vitest-axe`), `vitest.setup.ts`, `docs/completion.md`
- Create: `src/app/(app)/activities/a11y.test.tsx`, `e2e/activities.spec.ts`

- [ ] **Step 1: Write failing tests:** with `vitest-axe`, `toHaveNoViolations` on the rendered list page (with rows, empty and filtered-empty states) and on the detail page for a run/walk activity, a treadmill activity and a manual activity. e2e (Playwright, signed-out only because the suite has no test sign-in): `/activities` and `/activities/<uuid>` redirect to `/login`; no horizontal scroll at 360 px on `/login`.
- [ ] **Step 2: Run** `npx vitest run src/app/(app)/activities/a11y.test.tsx` and `npm run test:e2e`. Expected: any violations are real findings; fix them in the components (not in the tests), then PASS.
- [ ] **Step 3: Performance check (manual, owner-approved):** with the owner's say-so, seed 1,000 activities into a preview or local Supabase (not production) using `scripts/seed-activities.ts --user <id>`, confirm `/activities` renders in under 2 s, then `--clear`. Record the measured time in `docs/completion.md`.
- [ ] **Step 4: Full verification:** `npm run lint && npm run typecheck && npm run format:check && npm test && npm run build`. Expected: all pass.
- [ ] **Step 5: Update docs:** `docs/completion.md` Phase 3 section and the Obsidian `Projects/Stride/Stride.md` status; commit: `docs: Phase 3 complete`.

## Self-review notes

- Spec coverage: F6 list (filters, search, load 30, thumbnails, verdict badge when present, empty state) in Tasks 4 and 5; F7 stats, splits, fastest/slowest tags, laps, zone bar, charts, responsive in Tasks 6 and 7; F8 map (route, markers, colour modes with legend, fit, no-GPS state, attribution) in Task 8; chart and map hover sync in Tasks 7 and 8; edit basics in Task 9; accessibility and performance acceptance checks in Task 10.
- Deliberately not in this phase: privacy zones (Phase 7), findings, comparison and AI blocks (Phases 4, 5, 7), delete and export (Phase 7), the run-type re-analysis note (Phase 4).
- Rulings to record when executing: date filters use UTC day edges; edit page does not edit measured values of file-imported runs.
