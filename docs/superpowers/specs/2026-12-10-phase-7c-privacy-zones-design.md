# Phase 7c: privacy zones (F15)

## Intent

The owner shows runs to other people on screen. They do not want their home, or any other place they pick, to be visible when they do ("As the owner, I do not want my home address visible on screen when I show someone a run").

## Goals

1. **Manage zones in Settings.** A "Privacy zones" section lists the owner's zones, each with a label and a radius, and a Delete button. A zone is added by clicking a map or by typing latitude and longitude, with a radius of 100 to 1000 m and a label (default "Home").
2. **Hide what is inside a zone wherever a route is drawn:**
   - the run page map: the line, the start and finish dots, the km markers, and the dot that follows chart hover;
   - the route thumbnails in the Activities list;
   - the last-run card on the Dashboard.
     The line stops at the zone edge.
3. **"Show full route" on the run page** reveals everything for the owner, for that visit only.

## Non-goals

- Hiding anything in exports. The export is the owner's own data, so it stays complete.
- Changing stored data. Clipping happens when a route is drawn, so adding, changing or deleting a zone applies to every run at once, old and new.
- Hiding distance, pace, splits or charts. They contain no location.
- Randomising zone edges (the Strava approach). There is no sharing feature, and the owner chooses when to show their screen.

## Anti-goals

- Any point inside a zone drawn on a map or thumbnail while the route is hidden. That includes markers, hover dots and the map's bounds, which fit the visible route only.
- Hidden coordinates sent to the browser for the default view. With clipping on the server, the hidden parts are not in the page at all.
- Zone circles drawn on run maps. A circle's centre would show the very place being hidden. Circles appear only on the Settings map, where the owner manages them.

## Constraints

- Table `privacy_zones` exists: `id`, `user_id`, `label` (text, not null), `lat`, `lng`, `radius_m` (100–1000, checked in the database), `created_at`.
  - The row-level security policy `privacy_zones_all` allows the owner everything on their rows.
  - No migration is needed.
  - It is already in the export and in Delete everything.
- The run map is built on the server by `buildRouteMapData(stream, zones)` (where `zones` means heart-rate zones) from the run's stream, and drawn with MapLibre (`route-map.tsx`, `mapStyle` with the MapTiler key).
- Thumbnails come from `activities.route_geojson`, a simplified GeoJSON LineString, through `routeThumbPath`.
- Every query filters by `user_id`. Server actions follow the existing pattern.

## Approaches considered

1. **Clip on the server, reveal by reload (chosen).** The page is built with hidden parts removed. "Show full route" links to `?reveal=1`, and the server builds the full map. Hidden points are never in the default page, and the page carries one route. The cost is about a second of reload.
2. **Send both versions and switch in the browser.** The toggle is instant, but the page carries twice the route data and always holds the hidden points.

The owner chose approach 1.

## Decisions

1. **One geometry module, `src/lib/map/privacy.ts`, all pure:**
   - `insideAnyZone(lat, lng, zones): boolean`, using `haversineM`.
   - `maskStream(stream, zones): Stream` for the run map:
     - Every sample inside a zone gets `lat` and `lng` set to null, except a sample next to an outside sample. That one is moved to the point where the segment between them crosses the zone edge, found by interpolating between the two samples.
     - Distances, times, heart rate and the rest are untouched, so charts and km numbering stay correct.
     - The existing map code already skips pairs with a null coordinate, so the line breaks at the zone and ends on its edge.
   - `clipLine(coords: [lng, lat][], zones): [lng, lat][][]` for thumbnails: the pieces outside every zone, each starting and ending at an edge crossing, keeping only pieces with at least 2 points.
   - With no zones, both return their input unchanged.
2. **Run page.**
   - The page loads the owner's zones. Unless `searchParams.reveal === "1"`, it passes `maskStream(stream, privacyZones)` to `buildRouteMapData`.
   - Start, finish, km markers, hover samples and bounds then come only from visible samples, because they are derived from the masked stream.
   - **Button:** when the owner has at least one zone, the map card shows a link-button. "Show full route" links to `?reveal=1`; "Hide private areas" links back to the plain page. Below it, a muted line reads "Parts inside your privacy zones are hidden." or, when revealed, "Showing the full route."
   - **A run entirely inside zones** shows a map placeholder: "This route is inside your privacy zones." It also shows the "Show full route" button.
   - A run that never enters a zone looks exactly as today, button included (the owner may not know it misses every zone).
3. **Thumbnails.**
   - The Activities list and the Dashboard last-run card clip `route_geojson` with `clipLine` on the server before rendering.
   - `routeThumbPath` accepts pieces (`[lng, lat][][]`), fits the box to all of them, and returns one `points` string per piece, drawn as several polylines.
   - When nothing is left, the thumbnail shows the existing "no route" state.
4. **Settings: "Privacy zones" section.**
   - The section sits above "Your data". It shows a list of zones ("Home · 300 m", with Delete) and an "Add zone" form.
   - **Form fields:**
     - a map: a client component with MapLibre and the same style. Clicking sets the centre, and the circle is drawn as a GeoJSON polygon with the radius;
     - Latitude and Longitude inputs, kept in sync with the click;
     - Radius (m), a number from 100 to 1000, default 300;
     - Label, default "Home", up to 40 characters;
     - a Save zone button.
   - **The map starts** on the owner's most recent run start (`start_lat`/`start_lng`), else their first zone, else a world view. It shows existing zones as circles.
   - **Server actions** `addZone` and `deleteZone(id)` validate with zod: lat −90 to 90, lng −180 to 180, radius integer 100–1000, label 1–40 characters after trimming. Both filter by `user_id` and revalidate `/settings`, `/activities` and `/`. Run pages are dynamic and read zones on each visit.
   - **The limit is 10 zones.** Adding an 11th says "You can have up to 10 privacy zones."
   - **Copy:**
     - Intro: "Parts of a route inside a zone are hidden on maps and route pictures."
     - Empty state: "No privacy zones yet."
     - Errors use the field messages from the schema.
5. **Tests.**
   - **`maskStream`:**
     - A route crossing a zone has no non-null point inside any zone.
     - Its first and last visible points next to the zone lie on the edge, within 1 m.
     - A route entirely inside has no visible points.
     - No zones means unchanged.
     - Two zones both work.
   - **`clipLine`:** the same properties, for pieces.
   - **`buildRouteMapData` on a masked stream:** start, finish, km markers and samples are all outside zones.
   - **Run page:** default hides; `?reveal=1` shows the full route; the button text matches the state; the all-inside placeholder.
   - **Thumbnails:** the row and the Dashboard card draw clipped pieces.
   - **Actions:** validation (radius 99 and 1001 rejected), `user_id` on insert and delete, the 10-zone limit.
   - **Settings form:** typing coordinates and clicking the map both set the centre (map click tested through its handler), plus axe.

## Settled after the builder check (my calls; these override decisions 1 and 2 where they differ)

- **Chart points carry no coordinates.**
  - `buildChartPoints` copies `lat` and `lng` into every chart point, and those points go to the browser. That would put hidden coordinates in the page.
  - Nothing in the browser reads them: the map hover uses `RouteMapData.samples`.
  - So `ChartPoint` drops `lat` and `lng` altogether, for every run, zones or not.
  - A run page test asserts that no prop passed to a client component contains a coordinate inside a zone.
- **Clipping works on segments, not just samples.** `maskStream` clips each pair of consecutive samples against each circle (line–circle intersection in local metres). A segment with both ends outside can still cross a zone, after a GPS dropout, a pause or thinning.
  - For every edge crossing it inserts a synthetic sample on the edge.
  - Each synthetic sample's `dist`, `t`, `alt`, `hr`, `cad` and `spd` are interpolated linearly along the segment, so km markers and the hover dot stay in the right place.
  - Between the entry point and the exit point, the hidden part becomes one sample with `lat` and `lng` set to null. It carries values interpolated at the middle, which breaks the line.
  - `clipLine` uses the same segment clipping for thumbnails.
- **Masking happens after thinning.**
  - `buildRouteMapData(stream, hrZones, maxSamples, privacyZones = [])` masks after `capSamples`, so thinning can never bridge a hidden gap.
  - `kmMarkers` is computed on the masked full stream. A marker that falls in a hidden part is dropped.
  - A km whose route is entirely hidden gets no `kmBounds` entry, so its chip and map link do not appear. That is intended.
- **Two different empty states:**
  - If the masked build returns null but the unmasked one would not, the page shows "This route is inside your privacy zones." with "Show full route".
  - A run with no GPS still shows the existing "No route recorded".
- **Zones are loaded once per request** on each page that draws routes: the run page, the Activities list and the Dashboard.
- **`routeThumbPath(pieces: [number, number][][], …)` returns `string[]`.** Callers pass `clipLine(coords, zones)`, and the existing tests are updated.
- **The Settings map starts on the first zone when there is one.** Otherwise it starts on the most recent run start, then a world view.
- **`?reveal=1` is an ordinary parameter.** Only the owner can open the page, and links inside the app never carry it. A refresh or the back button may keep it, which is fine ("for that visit").

## Left to the builder

- How finely to interpolate the edge crossing. A straight-line interpolation between the two samples is enough at these distances.
- The circle polygon's number of points on the Settings map.
- How the Settings map component shares setup code with `route-map.tsx`.
