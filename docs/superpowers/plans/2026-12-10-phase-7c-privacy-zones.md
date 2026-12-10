# Phase 7c: Privacy Zones Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hide every part of a route inside the owner's privacy zones on maps and thumbnails, let the owner reveal it on the run page, and let them manage zones in Settings.

**Architecture:**

- One pure geometry module clips streams (`maskStream`, for the run map) and lines (`clipLine`, for thumbnails) by segment against circles.
- The server applies it whenever it builds a route for the browser; `?reveal=1` skips it.
- Zones are read once per request, and Settings gets server actions plus a small MapLibre picker.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase, MapLibre GL 6, zod 4, Vitest with Testing Library and vitest-axe, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-7c-privacy-zones-design.md`. Its "Settled after the builder check" section overrides decisions 1 and 2 where they differ.

## Global Constraints

- No migration. The `privacy_zones` table has `id`, `user_id`, `label` (not null), `lat`, `lng` and `radius_m` (100–1000).
- Every query filters by `user_id`.
- Clipping happens only when a route is drawn. Stored data and exports are never changed.
- A route is hidden by default. `searchParams.reveal === "1"` shows it in full on the run page only.
- No zone circle is drawn on any run map. Circles appear only on the Settings map.
- `ChartPoint` carries no `lat` or `lng`.
- There are at most 10 zones. Radius is an integer from 100 to 1000 (default 300). Label is 1–40 characters after trimming (default "Home"). Latitude is −90 to 90, longitude −180 to 180.
- Copy, verbatim:
  - "Show full route"
  - "Hide private areas"
  - "Parts inside your privacy zones are hidden."
  - "Showing the full route."
  - "This route is inside your privacy zones."
  - "Privacy zones"
  - "Parts of a route inside a zone are hidden on maps and route pictures."
  - "No privacy zones yet."
  - "You can have up to 10 privacy zones."
  - "Save zone"
  - "Radius (m)"
  - "Latitude"
  - "Longitude"
  - "Label"
- Never commit or push without asking the owner. No attribution trailers.

## Review Focus

1. **Two GPS points both outside a zone whose straight line crosses it** (a dropout or thinning): nothing is drawn inside the circle. Tests in Tasks 1 and 3.
2. **A run that starts and ends at home** (inside one zone at both ends): the start and finish dots sit on the edge, and the bounds fit only the visible part. Test in Task 3.
3. **Overlapping zones, and a zone the route only grazes** (touches the edge without entering): no zero-length pieces and no crash. Test in Task 1.
4. **A run entirely inside zones, or with only one visible point:** the placeholder shows, not "No route recorded" and not an error. Test in Task 3.
5. **An owner with no zones:** every page looks and works exactly as before. Tests in Tasks 3 and 4.

---

### Task 1: Clipping geometry

**Files:**

- Create: `src/lib/map/privacy.ts`
- Test: `src/lib/map/privacy.test.ts`

**Interfaces:**

- Produces:
  - `type PrivacyZone = { id: string; label: string; lat: number; lng: number; radiusM: number }`
  - `insideAnyZone(lat: number, lng: number, zones: PrivacyZone[]): boolean`. It is inclusive of the edge and uses `haversineM` from `@/lib/activity/geo`.
  - `maskStream(stream: Stream, zones: PrivacyZone[]): Stream`
  - `clipLine(coords: [number, number][], zones: PrivacyZone[]): [number, number][][]`. Coordinates are `[lng, lat]`. Only pieces with at least 2 points are returned.
  - `routePieces(route: unknown, zones: PrivacyZone[]): [number, number][][]`. It reads a GeoJSON LineString (the `route_geojson` column), drops non-finite points, and clips. It returns `[]` when there is no usable line.
- **Algorithm** (the signature doesn't settle it, so it's spelled out here):
  - Project each segment into local metres around its first point (x = Δlng·cos(lat)·111320, y = Δlat·110540).
  - Intersect it with each circle (the quadratic in t ∈ [0,1]) and collect the crossing parameters.
  - Sort them, and test the midpoint of each sub-segment with `insideAnyZone`.
  - Keep the outside sub-segments.
- **What `maskStream` emits:**
  - The outside original samples.
  - One synthetic sample at every crossing, with every field (`t`, `dist`, `alt`, `hr`, `cad`, `spd`) interpolated linearly at t. A null on either side stays null.
  - One null-coordinate sample between each entry and exit, with the other fields interpolated at the middle.
  - An original sample inside a zone is replaced by that single null sample, not kept.
  - With no zones, it returns the same object.

- [ ] **Step 1: Write the failing tests.** Use a zone `{ lat: 0, lng: 0, radiusM: 300 }` and a straight east–west route along lat 0 from lng −0.01 to 0.01, sampled every 0.001°.
  - `maskStream hides every point inside a zone`: every non-null (lat, lng) satisfies `haversineM(...) >= 299.5`.
  - `maskStream ends the line on the edge`: the visible samples on each side of the gap are within 1 m of 300 m from the centre.
  - `maskStream interpolates distance at the edge`: the edge sample's `dist` lies strictly between its neighbours' and matches the fraction of its position within 1 m.
  - `maskStream breaks the line`: there is exactly one sample with null lat between the two edge samples.
  - `maskStream clips a segment whose ends are both outside`: two samples at lng −0.01 and +0.01 only. The result has 2 edge samples and a null between them, and no drawn pair crosses the circle.
  - `maskStream hides a route entirely inside`: every lat is null.
  - `maskStream keeps a stream with no zones`: `toBe` the input.
  - `maskStream handles two zones and overlapping zones`: no visible point is inside either.
  - `clipLine` covers the same cases, plus one more: `a line that grazes the edge returns one piece and no zero-length pieces`.
  - `routePieces reads a LineString and ignores anything else`: `null`, `{type:"Point"}` and a 1-point line all give `[]`.
- [ ] **Step 2: Run them.** `npx vitest run src/lib/map/privacy.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 2: Chart points without coordinates

**Files:**

- Modify: `src/lib/charts/series.ts`. Remove `lat` and `lng` from `ChartPoint` and from `buildChartPoints`.
- Modify: any test or fixture that builds `ChartPoint` with them (`grep -rn "lat:" src/lib/charts "src/app/(app)/activities/[id]"`).
- Test: `src/lib/charts/series.test.ts`

- [ ] **Step 1: Write the failing test.** `chart points carry no coordinates`: for a stream with lat and lng, `Object.keys(buildChartPoints(stream)[0])` contains neither `"lat"` nor `"lng"`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Remove the fields.** Then fix the compile errors that `npx tsc --noEmit` lists. Expected: no consumer reads them; if one does, stop and record a ruling.
- [ ] **Step 4: Run** `npx vitest run src/lib/charts "src/app/(app)/activities/[id]"` and `npx tsc --noEmit`. Expected: PASS and clean.
- [ ] **Step 5: Commit** (after asking).

### Task 3: Run page map, hiding and reveal

**Files:**

- Create: `src/lib/map/privacy-load.ts`, with `loadPrivacyZones(db: SupabaseClient, userId: string): Promise<PrivacyZone[]>`. It selects `id, label, lat, lng, radius_m`, applies `.eq("user_id", userId)`, orders by `created_at`, maps `radius_m` to `radiusM`, and throws on error.
- Modify: `src/lib/map/route-data.ts`. The new signature is `buildRouteMapData(stream, zones, maxSamples = 1500, privacyZones: PrivacyZone[] = [])`.
  - Use `const s = maskStream(capSamples(stream, maxSamples), privacyZones)`.
  - Compute `kmMarkers` on `maskStream(stream, privacyZones)`, dropping any marker without a visible position.
  - It returns null when fewer than 2 visible consecutive points remain (this is what already happens when `plain.features` is empty).
- Modify: `src/app/(app)/activities/[id]/page.tsx`.
  - It now takes `searchParams: Promise<{ reveal?: string }>`.
  - It loads zones with the signed-in user's id.
  - `reveal = searchParams.reveal === "1"`, and it builds `mapData` with `reveal ? [] : privacyZones`.
  - `hiddenByZones` is true when `mapData` is null, the run has GPS, zones were applied, and `buildRouteMapData(stream, zones)` without zones is not null.
  - When `privacyZones.length > 0`, it renders a `PrivacyToggle` under the map.
- Create: `src/app/(app)/activities/[id]/privacy-toggle.tsx` (a server component): `PrivacyToggle({ id, revealed }: { id: string; revealed: boolean })`. It renders a secondary `Button asChild` `Link`, either "Show full route" to `/activities/<id>?reveal=1` or "Hide private areas" to `/activities/<id>`. Under it, the muted line "Parts inside your privacy zones are hidden." or "Showing the full route.".
- Modify: `src/app/(app)/activities/[id]/route-map.tsx`. It gets a new prop `hiddenByZones?: boolean`. When `data` is null and `hiddenByZones` is set, it shows "This route is inside your privacy zones." instead of "No route recorded".
- Tests:
  - `src/lib/map/privacy-load.test.ts`
  - `src/lib/map/route-data.test.ts` (add cases)
  - `src/app/(app)/activities/[id]/page.test.tsx` (add cases)

- [ ] **Step 1: Write the failing tests:**
  - `loadPrivacyZones filters by user and maps radius_m`, using the fake db from `@/lib/body/fake-db`.
  - `buildRouteMapData hides markers inside zones`:
    - A route that starts and ends inside the zone at the origin and loops outside it.
    - `start`, `finish`, every `kmMarkers` entry, every `samples` entry, every coordinate in `collection` and `lines`, and both `bounds` corners are ≥ 299.5 m from the centre.
  - `buildRouteMapData with thinning never bridges a zone`: with `maxSamples` 10 on a 500-sample stream crossing the zone, no drawn segment passes within 290 m of the centre (sample the segment at 20 points).
  - `buildRouteMapData without privacy zones is unchanged`: deep-equal to the current output for the existing fixture.
  - **Page** (mock `@/lib/map/privacy-load`; the existing RouteMap mock also renders `hiddenByZones`):
    - `hides by default and offers Show full route`: the map gets masked data and the link `href` is `/activities/<id>?reveal=1`.
    - `reveal=1 shows the full route and offers Hide private areas`.
    - `no toggle without zones`.
    - `says the route is inside your zones when nothing is visible`.
    - `sends no coordinate inside a zone to any client prop`:
      - Walk the rendered element tree, like `client-props.test.tsx` does.
      - JSON-stringify the props of `RouteMap` and `RunCharts`.
      - Assert that no number pair within 299 m of the zone centre appears. For simplicity, use a fixture whose inside points have a unique latitude, such as `0.0001234`, and assert that string is absent.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the files above.
- [ ] **Step 4: Run** `npx vitest run src/lib/map "src/app/(app)/activities"`. Expected: PASS. Mock `@/lib/map/privacy-load` wherever the page is rendered (`a11y.test.tsx` too).
- [ ] **Step 5: Commit** (after asking).

### Task 4: Thumbnails

**Files:**

- Modify: `src/lib/map/route-thumb.ts`. The signature becomes `routeThumbPath(pieces: [number, number][][], width = 96, height = 64, pad = 4): string[] | null`. It fits the box to all pieces and returns one `points` string per piece, or null when there are none.
- Modify: `src/app/(app)/activities/route-thumb.tsx`. The prop becomes `RouteThumb({ pieces }: { pieces: [number, number][][] })`, with one `<polyline>` per piece in the same SVG.
- Modify: `src/app/(app)/activities/activity-row.tsx`. It gets a new prop `pieces: [number, number][][]`, passed to `RouteThumb`.
- Modify: `src/app/(app)/activities/page.tsx`. It loads zones once and passes `pieces={routePieces(row.route_geojson, zones)}`.
- Modify: `src/app/(app)/(home)/page.tsx`. It loads zones in its `Promise.all` and passes `lastRunPieces = routePieces(lastRun.route, zones)` to `DashboardView`.
- Modify: `src/app/(app)/(home)/dashboard-view.tsx`. It gets a new data field `lastRunPieces: [number, number][][]`, used by `RouteThumb`.
- Tests:
  - `src/lib/map/route-thumb.test.ts` (updated)
  - `activity-row.test.tsx`
  - `dashboard-view.test.tsx`
  - the activities `page.test.tsx` and home `page.test.tsx` where they exist

- [ ] **Step 1: Write and update the failing tests:**
  - `routeThumbPath draws one path per piece and fits all pieces`.
  - `routeThumbPath returns null for no pieces`.
  - `RouteThumb draws a polyline per piece and the No route state for none`.
  - `Activities page clips thumbnails with the owner's zones`: mock `loadPrivacyZones`, and the row gets 2 pieces for a route crossing the zone.
  - `Dashboard last run uses the clipped pieces`.
  - `with no zones the thumbnail is the whole route` (Review Focus 5).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run src/lib/map "src/app/(app)/activities" "src/app/(app)/(home)" "src/app/(app)/client-props.test.tsx"` and `npx tsc --noEmit`. Expected: PASS and clean.
- [ ] **Step 5: Commit** (after asking).

### Task 5: Zone actions

**Files:**

- Create: `src/lib/map/privacy-schema.ts`, with `zoneSchema`, a zod object over the `FormData` strings:
  - `label`: trimmed, 1–40, default "Home";
  - `lat` and `lng`: numbers in range, message "Enter a latitude from −90 to 90" or "Enter a longitude from −180 to 180";
  - `radius_m`: integer 100–1000, message "Choose a radius from 100 to 1000 m".
- Create: `src/app/(app)/settings/zone-actions.ts` (`"use server"`):
  - `addZone(prev: ZoneState, formData: FormData): Promise<ZoneState>`.
  - `deleteZone(id: string): Promise<{ error?: string }>`.
  - `ZoneState = { status: "idle" | "saved" | "error"; fieldErrors?: Record<string,string>; formError?: string; savedAt?: number }`, exported as a type only.
  - `addZone` counts existing zones (head count, `user_id`). At 10 or more it returns `formError: "You can have up to 10 privacy zones."`. Otherwise it inserts with `user_id`.
  - `deleteZone` deletes by `id` and `user_id`.
  - Both revalidate `/settings`, `/activities` and `/`.
- Test: `src/app/(app)/settings/zone-actions.test.ts`

- [ ] **Step 1: Write the failing tests:**
  - `adds a zone for this user`.
  - `rejects radius 99 and 1001`.
  - `rejects latitude 91`.
  - `defaults the label to Home`.
  - `refuses an eleventh zone`.
  - `deletes only this user's zone`.
  - `requires a signed-in user`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 6: Settings "Privacy zones" section

**Files:**

- Create: `src/app/(app)/settings/zone-map.tsx` (client). It is `ZoneMap({ center, zones, draft, onPick }: { center: [number, number] | null; zones: PrivacyZone[]; draft: { lat: number; lng: number; radiusM: number } | null; onPick: (lat: number, lng: number) => void })`.
  - It uses MapLibre with `mapStyle({ key: process.env.NEXT_PUBLIC_MAPTILER_KEY, dark })` as `route-map.tsx` does.
  - It draws existing zones and the draft as GeoJSON circle polygons (64 points).
  - A click calls `onPick`.
  - It starts on `center` at zoom 14, or a world view at zoom 1 when `center` is null.
- Create: `src/app/(app)/settings/privacy-zones.tsx` (client). It is `PrivacyZones({ zones, center }: { zones: PrivacyZone[]; center: [number, number] | null })`.
  - It shows the intro, then the list ("Home · 300 m" and a "Delete" button calling `deleteZone`), or "No privacy zones yet.".
  - It has the add form: the map, then Latitude, Longitude, Radius (m) (number, min 100, max 1000, default 300) and Label (default "Home"), then "Save zone".
  - The inputs are controlled: clicking the map fills Latitude and Longitude to 6 decimals, and typing moves the draft.
  - The form is submitted by hand with `startTransition`, like `details-form.tsx`, so React does not reset it.
  - After a save it clears the draft.
- Modify: `src/app/(app)/settings/page.tsx`.
  - It loads zones and the latest run start (`activities`: `start_lat, start_lng`, `user_id`, `not("start_lat","is",null)`, newest `started_at`, `limit(1)`).
  - `center` is the first zone, else that start, else null.
  - It renders `<section aria-labelledby="privacy-zones"><h2 id="privacy-zones">Privacy zones</h2>…` above "Your data".
- Modify: `src/app/(app)/settings/page.test.tsx` (mock the new loaders and `./privacy-zones`), and `docs/completion.md` (the 7b row says "Done; export checked live 2026-12-10"; add a 7c row, a section and Next: Phase 7d).
- Test: `src/app/(app)/settings/privacy-zones.test.tsx`. Mock `./zone-map` as a button that calls `onPick(-26.1, 28.05)`, and mock `./zone-actions`.

- [ ] **Step 1: Write the failing tests:**
  - `lists zones and deletes one`.
  - `says when there are no zones`.
  - `clicking the map fills latitude and longitude`: `-26.100000` and `28.050000`.
  - `typing coordinates and saving sends the form`: `addZone` gets lat, lng, radius_m and label.
  - `shows field errors from the action`.
  - `keeps the typed values after a failed save` (no form reset).
  - Axe passes.
  - Settings page: `shows the Privacy zones section with the first zone as centre`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the full checks.** `npm run lint`, `npm run typecheck`, `npx prettier --check` on changed files, `npm test`, `npm run build` and `npm run test:e2e`. Expected: all clean or passing. Record the counts in `docs/completion.md`.
- [ ] **Step 5: Commit** (after asking).
