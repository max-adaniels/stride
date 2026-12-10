# Phase 2: Import Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any Forerunner 55 FIT file, GPX/TCX file or Garmin zip becomes stored activities (with splits, best efforts, zone seconds, route and the original file), without duplicates, plus manual run entry.

**Architecture:** Parsing happens in the browser inside a Web Worker (unzip, read, hash, normalise) and sends one normalised activity at a time to `POST /api/activities/import`. The route validates with Zod, de-duplicates, computes derived data with pure functions in `lib/activity`, and writes everything in one Postgres function call using the service role. Originals go to the private `fit-originals` bucket through a signed upload URL.

**Tech Stack:** Next.js 15, TypeScript, Zod 4, Vitest, `@garmin/fitsdk`, `fflate`, `fast-xml-parser`, Supabase (service role on the server only).

**Spec:** `docs/01-product-requirements.md` (F3, F4, F5), `docs/02-technical-requirements.md` (sections 2 to 5), `docs/03-app-flow.md` (/import, /activities/new), `docs/05-backend-schema.md` (sections 4 and 6), `docs/06-implementation-plan.md` (Phase 2).

## Global Constraints

- Latitude/longitude: degrees = semicircles x (180 / 2^31).
- Cadence stored and shown as steps per minute = 2 x (recorded cadence + fractional cadence). Same x2 for GPX/TCX run cadence.
- Use `enhanced_speed` and `enhanced_altitude` when present, else `speed` and `altitude`. Every field is optional.
- Moving time = session `total_timer_time`; elapsed = `total_elapsed_time`. Start time stored as UTC; `utc_offset_min` = (`activity.local_timestamp` - UTC timestamp) in minutes.
- Nothing assumes one sample per second (recording interval was 1 to 14 s, median 5). All maths uses timestamps and interpolation.
- Duplicate detection, in order: SHA-256 of file contents; Garmin activity ID from `<id>_ACTIVITY.fit`; same start within 5 s and duration within 5 s.
- Import is sequential (concurrency 1), reports progress, can be cancelled; one failing file never stops the batch.
- Uploaded file limit 25 MB each; must parse as FIT, GPX or TCX or be rejected; never executed.
- Streams are capped at 6 hours: longer streams are thinned to at most 21,600 samples by uniform stride.
- Stored route is a simplified LineString of at most 200 points.
- Every route requires a valid session whose email equals `OWNER_EMAIL`, validates input with Zod, and never logs request bodies or coordinates.
- `SUPABASE_SERVICE_ROLE_KEY` is read on the server only, never `NEXT_PUBLIC_`, never committed, never pasted in chat.
- Profile values from a watch file (max/resting HR, weight, height, sex) are offered, never applied automatically.
- Metric units. Minimum viewport 360 px, tap targets 44 x 44 px, WCAG 2.2 AA, colour never the only carrier of meaning.
- Keep the 72 existing unit tests and 30 e2e tests green; Prettier and ESLint clean; one commit per task.
- Real watch files contain location and health data: never commit them. Committed fixtures are synthetic.

## Review Focus

1. A FIT file with no `session` or no `record` messages (settings or wellness file): fails alone with "Not an activity file"; never creates a zero-length run. (Task 2)
2. A zip with `__MACOSX/`, `._name.fit`, nested zips and a non-activity FIT: junk skipped silently, nested zips opened, the non-activity file reported as failed. (Task 4)
3. A run under 1 km, or one with a 60 s gap in the samples: one partial split, no NaN, Infinity or negative duration. (Task 1)
4. An indoor file (no coordinates) and a file with zero distance: imports with `has_gps = false`, no route, no crash; pace is null for zero distance. (Tasks 1, 2, 6)
5. The same run arriving twice with different bytes (Connect zip and watch file): caught by Garmin ID or start/duration, not created twice, including two concurrent requests. (Task 6)
6. Manual run with a future date, average above maximum heart rate, or a start/duration equal to an existing run: inline error, nothing saved. (Task 8)

---

## File Structure

- `src/lib/activity/` pure, no I/O: `types.ts`, `streams.ts`, `splits.ts`, `best-efforts.ts`, `zone-seconds.ts`, `route.ts`, `names.ts`, `derive.ts`.
- `src/lib/import/` browser-side readers and runner: `fit.ts`, `gpx.ts`, `tcx.ts`, `inputs.ts`, `hash.ts`, `run-import.ts`, `client.ts`, `import.worker.ts`, `watch-folder.ts`.
- `src/lib/supabase/admin.ts` service-role client (server only).
- `src/app/api/activities/import/route.ts`, `src/app/api/activities/upload-url/route.ts`, `src/app/api/import-jobs/route.ts`, `src/app/api/import-jobs/[id]/route.ts`.
- `src/app/(app)/import/` page, `import-client.tsx`, `use-import.ts`, `watch-card.tsx`, `actions.ts`.
- `src/app/(app)/activities/new/` page, `new-run-form.tsx`, `actions.ts`; `src/lib/manual-activity.ts`.
- `supabase/migrations/20261107000005_import_activity.sql`, `supabase/tests/import_activity.test.sql`.
- `tests/fixtures/build-fit.ts` synthetic FIT builder; `scripts/inspect-fit.ts` local-only check.

### Task 1: Activity types and pure computation

**Files:**

- Create: `src/lib/activity/{types,streams,splits,best-efforts,zone-seconds,route,names}.ts` and a `*.test.ts` beside each.

**Interfaces:**

- Produces (`types.ts`):
  - `type Stream = { t: number[]; lat: (number|null)[]; lng: (number|null)[]; dist: (number|null)[]; alt: (number|null)[]; hr: (number|null)[]; cad: (number|null)[]; spd: (number|null)[] }`, all arrays the same length, `t` in seconds from start, strictly increasing.
  - Zod schemas `lapSchema`, `segmentSchema` (`kind: "run"|"walk"|"stand"|"other"`, `startOffsetS`, `durationS`, `distanceM`, `avgSpeedMps`, `avgHr`, `maxHr`, `avgCadenceSpm`), `profileHintsSchema` (`maxHr`, `restingHr`, `weightKg`, `heightCm`, `sex`, all nullable), `parsedActivitySchema` (`source: "fit"|"gpx"|"tcx"`, `sport`, `name`, `startedAt` ISO UTC, `utcOffsetMin`, `elapsedS`, `movingS`, `distanceM`, `avgHr`, `maxHr`, `avgCadenceSpm`, `ascentM`, `descentM`, `calories`, `avgTempC`, `hasGps`, `garminDevice`, `garminActivityId`, `isRunWalk`, `laps`, `segments`, `stream: Stream|null`, `watchZoneBounds: number[6]|null`, `profileHints|null`) and `normalisedActivitySchema = parsedActivitySchema.extend({ fileSha256: sha256 hex string })`. Types `ParsedActivity`, `NormalisedActivity`.
- `streams.ts`: `capSamples(s: Stream, max = 21600): Stream`.
- `splits.ts`: `type Split = { index: number; distanceM: number; durationS: number; paceSPerKm: number; avgHr: number|null; avgCadenceSpm: number|null; elevationChangeM: number|null }`; `computeSplits(s: Stream): Split[]` (1000 m splits found by interpolating time at each km mark; last split partial).
- `best-efforts.ts`: `type BestEffort = { label: "1km"|"1mi"|"5km"|"10km"|"longest"; valueS: number|null; valueM: number|null }`; `computeBestEfforts(s: Stream): BestEffort[]` (fastest window of 1000, 1609.344, 5000, 10000 m by interpolation, only when total distance is at least the target; `longest` always present with `valueM`).
- `zone-seconds.ts`: `computeZoneSeconds(s: Stream, zones: Zone[]): number[]` (5 values; `Zone` from `src/lib/hr-zones.ts`; each interval between samples counts toward the zone of the earlier sample's HR; HR below Z1 min counts as Z1, above Z5 max as Z5; null HR skipped).
- `route.ts`: `simplifyRoute(s: Stream, maxPoints = 200): { type: "LineString"; coordinates: [number, number][] } | null` ([lng, lat]; Douglas-Peucker with growing tolerance until at most `maxPoints`; null when fewer than 2 GPS points).
- `names.ts`: `defaultActivityName(startedAtUtc: string, utcOffsetMin: number): string` returning "Morning run" (05:00-11:59 local), "Afternoon run" (12:00-16:59), "Evening run" (17:00-20:59), "Night run" otherwise.

- [ ] **Step 1: Write failing tests.** Fixture stream: samples every 5 s for 1500 s at constant 4 m/s (6000 m). Assertions: `computeSplits` gives 6 splits of 1000 m, `durationS` 250, `paceSPerKm` 250; a 2500 m stream gives 3 splits, the last `distanceM` 500 and `durationS` 125; the same run sampled at irregular 1/14 s intervals gives the same pace within 0.5 s; a stream with a 60 s sample gap (distance advancing normally) gives finite, positive durations; a 600 m stream gives one split of 600 m. `computeBestEfforts` on km times 300/240/300 s returns `1km.valueS` 240 and no `5km`; on the 6000 m constant stream `5km.valueS` 1250, `longest.valueM` 6000. `computeZoneSeconds` with zones from `computeZones({method:"watch", maxHr:200, watchBounds:[100,120,140,160,180,200]})`: 10 s at HR 130 (Z2) gives `[0,10,0,0,0]`, HR 90 gives Z1, HR 210 gives Z5, null HR adds nothing. `simplifyRoute` on 546 points returns at most 200 points keeping first and last; no GPS returns null. `capSamples` on 30,000 samples returns at most 21,600, keeping first and last. `defaultActivityName` for 03:30Z with offset +120 returns "Morning run".
- [ ] **Step 2: Run** `npx vitest run src/lib/activity` and confirm failures.
- [ ] **Step 3: Implement** the signatures above (pure functions, no I/O).
- [ ] **Step 4: Run** the same command; all pass. Run `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(activity): types and pure split, best-effort, zone and route maths`.

### Task 2: FIT reader and synthetic fixture

**Files:**

- Create: `src/lib/import/fit.ts`, `src/lib/import/fit.test.ts`, `src/lib/activity/garmin-id.ts` (+ test), `tests/fixtures/build-fit.ts`
- Modify: `package.json` (add `@garmin/fitsdk`)

**Interfaces:**

- Consumes: `ParsedActivity`, `capSamples` (Task 1).
- Produces: `parseFit(bytes: Uint8Array, fileName: string): ParsedActivity` (throws `Error` with a human reason); `parseGarminActivityId(fileName: string): number | null` (matches `^(\d+)_ACTIVITY\.fit$` case-insensitively); `buildFitFile(spec?: Partial<FitSpec>): Uint8Array` in the fixtures folder, defaulting to a synthetic Forerunner 55 run/walk file.

- [ ] **Step 1: Write failing tests** (`// @vitest-environment node`). `buildFitFile()` default writes 546 `record` messages (timestamps every 1 to 14 s, median 5), session distance 5240 m, `total_timer_time` 2700 s, average HR 158, max HR 200, 6 laps, 10 `rwd_run` and 12 `rwd_walk` splits, cadence 67 with fraction 0.6875, `time_in_zone` boundaries as six percent-of-max edges (50,60,70,80,90,100) with max 200 and resting 60, `user_profile` with weight, height, sex. Coordinates are synthetic (not a real place). Assertions on `parseFit(buildFitFile(), "12345678901_ACTIVITY.fit")`: `stream.t.length` 546; `distanceM` 5240; `movingS` 2700; `avgHr` 158; `maxHr` 200; `laps.length` 6; run segments 10 and walk segments 12; `isRunWalk` true; `avgCadenceSpm` between 134 and 136; `garminActivityId` 12345678901; `watchZoneBounds` `[100,120,140,160,180,200]`; `profileHints.maxHr` 200 and `restingHr` 60 with weight and height non-null; `hasGps` true; latitudes within -90..90 (semicircle conversion). Further tests: a build with no GPS fields gives `hasGps` false and null lat/lng; a file with only `file_id` and `device_info` throws "Not an activity file"; a file with `session` but no `record` throws "Not an activity file"; truncated bytes throw "Not a valid FIT file"; `enhanced_speed` preferred over `speed`; `parseGarminActivityId("abc.fit")` is null.
- [ ] **Step 2: Run** `npx vitest run src/lib/import/fit.test.ts` and confirm failure.
- [ ] **Step 3: Implement** `parseFit` with `Decoder`/`Stream` from `@garmin/fitsdk` (check `Decoder.isFIT` and `checkIntegrity` first), mapping per Global Constraints; segments from `split` messages (`rwd_run`→run, `rwd_walk`→walk, `rwd_stand`→stand, others→other); `watchZoneBounds` only when `time_in_zone` holds exactly six percent edges, converted to `round(max x pct / 100)`, else null (never guess). Build the fixture with the SDK `Encoder`.
- [ ] **Step 4: Run** the tests; all pass.
- [ ] **Step 5: Commit** `feat(import): FIT reader with synthetic Forerunner 55 fixture`.

### Task 3: GPX and TCX readers

**Files:** Create `src/lib/import/{gpx,tcx}.ts` + tests; modify `package.json` (add `fast-xml-parser`).

**Interfaces:** Consumes `ParsedActivity`. Produces `parseGpx(text: string, fileName: string): ParsedActivity` and `parseTcx(text: string, fileName: string): ParsedActivity`.

- [ ] **Step 1: Write failing tests** with inline XML strings: a 4-point GPX (with `gpxtpx:hr` and `gpxtpx:cad` 80) gives `source` "gpx", `hasGps` true, cadence 160, distance by haversine within 1 percent of the known 3 x 100 m hops, `elapsedS` equal to last minus first time, `movingS` excluding gaps over 30 s; a TCX with `DistanceMeters`, `HeartRateBpm` and `Cadence` gives `source` "tcx" and uses `TotalTimeSeconds` for `movingS`; a TCX without `Position` gives `hasGps` false; malformed XML and XML with no points throw "Not a valid GPX file" / "Not a valid TCX file".
- [ ] **Step 2: Run** the tests; confirm failure.
- [ ] **Step 3: Implement** both with `fast-xml-parser`; name from `<name>` else `defaultActivityName`; `utcOffsetMin` 0 (neither format carries a local offset; the profile time zone is applied on display).
- [ ] **Step 4: Run** the tests; pass. **Step 5: Commit** `feat(import): GPX and TCX readers`.

### Task 4: Input expansion, hashing and the import runner

**Files:** Create `src/lib/import/{inputs,hash,run-import,client,import.worker}.ts` + tests; modify `package.json` (add `fflate`).

**Interfaces:**

- Consumes: `parseFit`, `parseGpx`, `parseTcx`, `NormalisedActivity`.
- Produces:
  - `sha256Hex(bytes: Uint8Array): Promise<string>`.
  - `type ImportItem = { name: string; kind: "fit"|"gpx"|"tcx"; bytes: Uint8Array } | { name: string; error: string }`; `expandInputs(files: File[], signal?: AbortSignal): AsyncGenerator<ImportItem>`: opens zips recursively (depth up to 4), ignores `__MACOSX/`, names starting with `._` and files that are not `.fit/.gpx/.tcx/.zip`, yields an error item for entries over 25 MB (not inflated) and for corrupt zips.
  - `type FileResult = { file: string; status: "imported"|"duplicate"|"failed"; activityId?: string; reason?: string; originalSaved?: boolean; profileHints?: ProfileHints }`.
  - `interface ImportClient { createJob(method: ImportMethod): Promise<string>; importActivity(jobId: string, a: NormalisedActivity): Promise<{ status: "imported"; activityId: string } | { status: "duplicate"; reason: string }>; uploadOriginal(sha256: string, ext: "fit"|"gpx"|"tcx", bytes: Uint8Array): Promise<void>; finishJob(jobId: string, summary: ImportSummary, results: FileResult[]): Promise<void> }` with `ImportMethod = "watch_folder"|"zip"|"files"`.
  - `runImport(args: { files: File[]; method: ImportMethod; client: ImportClient; onProgress: (p: { processed: number; current: string }) => void; onResult: (r: FileResult) => void; signal: AbortSignal }): Promise<ImportSummary>` where `ImportSummary = { jobId: string; imported: number; duplicates: number; failed: number; cancelled: boolean }`. Sequential; a thrown error becomes a `failed` result; abort stops before the next file and sets `status` "cancelled" via `finishJob`.
  - `createFetchImportClient(): ImportClient` in `client.ts` (calls the Task 6 routes; uploads with `createClient(url, anonKey).storage.from("fit-originals").uploadToSignedUrl(path, token, bytes)`). `import.worker.ts` wires `runImport` to `postMessage`.

- [ ] **Step 1: Write failing tests** (`// @vitest-environment node`, zips built with `fflate.zipSync`): single zip with one FIT yields one item; a zip containing a zip containing a FIT yields it; `__MACOSX/x.fit`, `._a.fit` and `readme.txt` yield nothing; a 26 MB entry yields an error item; a corrupt zip yields one error item. `runImport` with a fake client: 3 files (one corrupt) gives `imported` 2, `failed` 1 with the reason, and `onResult` called 3 times; a duplicate response counts as `duplicate`; aborting after the first result leaves later files unprocessed and `cancelled` true; 300 tiny entries call `onProgress` 300 times; `uploadOriginal` failure keeps status `imported` with `originalSaved` false; the sha256 of `"abc"` equals the known vector `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
- [ ] **Step 2: Run** `npx vitest run src/lib/import`; confirm failures.
- [ ] **Step 3: Implement** to the signatures. Use `unzipSync` with a `filter` on name and `originalSize`.
- [ ] **Step 4: Run** the tests; pass. **Step 5: Commit** `feat(import): zip expansion, hashing and sequential import runner`.

### Task 5: Database function and admin client

**Files:** Create `supabase/migrations/20261107000005_import_activity.sql`, `supabase/tests/import_activity.test.sql`, `src/lib/supabase/admin.ts`; modify `src/lib/supabase/database.types.ts` (regenerate), `.github/workflows/ci.yml` only if the `db` job needs the new test file listed.

**Interfaces:** Produces SQL `public.import_activity(p_user uuid, p_activity jsonb, p_laps jsonb, p_segments jsonb, p_splits jsonb, p_stream jsonb, p_best jsonb, p_job uuid) returns uuid` (security invoker, `set search_path = ''`, execute granted to `service_role` only; inserts the activity and all child rows in one transaction; returns the new id, or null on a unique violation of any of the three duplicate indexes); TS `createSupabaseAdminClient()` (throws "SUPABASE_SERVICE_ROLE_KEY is not set" when missing; file starts with `import "server-only"`; add the `server-only` dependency).

- [ ] **Step 1: Write the failing SQL test** in the existing DO-block style: calling the function twice with the same `file_sha256` returns an id then null, leaves exactly one activity, and the child row counts equal the payload lengths; `anon` and `authenticated` cannot execute it.
- [ ] **Step 2: Run** it locally if a database is available, else note it runs in CI `db`; expect failure (function missing).
- [ ] **Step 3: Write the migration**; apply it to `stride-prod` with the Supabase connector (`apply_migration`), run `get_advisors` (security) and regenerate types.
- [ ] **Step 4: Verify** the SQL test passes and advisors show no new warnings.
- [ ] **Step 5: Commit** `feat(db): import_activity function and service-role client`.

### Task 6: Import routes

**Files:** Create the four route files listed in File Structure, `src/lib/activity/derive.ts` + tests, route tests beside each route.

**Interfaces:**

- Consumes: `normalisedActivitySchema`, all of `lib/activity`, `computeZones`, `resolveMaxHr`, `isOwnerEmail`, `createSupabaseServerClient`, `createSupabaseAdminClient`.
- Produces: `deriveActivity(a: NormalisedActivity, profile: { maxHr: number | null; restingHr: number | null; zoneMethod: ZoneMethod; birthYear: number | null }): { splits: Split[]; bestEfforts: BestEffort[]; hrZoneSeconds: number[] | null; route: LineString | null; startLat: number | null; startLng: number | null; name: string }` (zones use `watchZoneBounds` when present, else the profile; null when no max HR is known).
- Routes: `POST /api/import-jobs` body `{ method }` → `{ jobId }`; `PATCH /api/import-jobs/[id]` body `{ status, imported, duplicates, failed, totalFiles, results }`; `POST /api/activities/upload-url` body `{ sha256, ext }` → `{ path, token }` with `path = "<userId>/<sha256>.<ext>"`; `POST /api/activities/import` body `{ jobId, activity }` → 200 `{ status: "imported", activityId }`, 200 `{ status: "duplicate", reason: "same file" | "same Garmin activity" | "same start time and duration" }`, 400 `{ status: "failed", reason }`, 401 no session, 403 not owner.

- [ ] **Step 1: Write failing tests.** `deriveActivity`: the Task 2 fixture gives 6 splits (5 full plus a partial of 182 m), a `1km` best effort, 5 zone values summing to at most `movingS`, a route of at most 200 points, and `name` from `defaultActivityName`; an indoor activity gives `route` null and null start coordinates; zero distance gives empty splits and best efforts without throwing. Route handlers (mock the two Supabase factories): no session → 401; wrong email → 403; invalid body → 400 with a reason and no database call; existing sha → `duplicate` "same file"; existing Garmin ID → "same Garmin activity"; start within 5 s and `movingS` within 5 s → "same start time and duration"; `import_activity` returning null → `duplicate`; success calls the function once with `p_user` equal to the session user id, never a client-supplied id; no `console` call receives the body. Job routes reject updates for a job owned by another user.
- [ ] **Step 2: Run** `npx vitest run src/lib/activity/derive.test.ts src/app/api`; confirm failure.
- [ ] **Step 3: Implement** `deriveActivity` and the routes. Duplicate lookups filter by `user_id` using the admin client. Reject bodies over 4 MB with 413.
- [ ] **Step 4: Run** the tests; pass; `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(import): import, upload-url and import-job routes`.

### Task 7: Import page

**Files:** Replace `src/app/(app)/import/page.tsx`; create `import-client.tsx`, `use-import.ts`, `watch-card.tsx`, `actions.ts`, `src/lib/import/watch-folder.ts` and tests.

**Interfaces:**

- Consumes: `createFetchImportClient`, `FileResult`, `ImportSummary`, `ProfileHints`.
- Produces: `supportsDirectoryPicker(): boolean`; `filterNewFiles(files: { name: string; size: number; lastModified: number }[], seen: Set<string>): typeof files` (key `name:size:lastModified`); `rememberHandle` / `loadHandle` (IndexedDB only); server action `applyWatchProfile(hints: ProfileHints): Promise<{ ok: true } | { ok: false; error: string }>` which validates with Zod and updates `profiles` `max_hr`, `resting_hr`, `height_cm`, `sex` (only the values present) and `hr_source` "watch". Weight is shown but not stored (the body log is a later phase).

- [ ] **Step 1: Write failing tests** (Testing Library): three tabs "From my watch (USB)", "From Garmin Connect (zip)", "Single files" each show their step-by-step text; with no directory picker the "Choose watch folder" button is absent and an explanation plus the multi-file picker is shown; progress bar with a Cancel button appears while running and Cancel aborts; results list shows imported, duplicate and failed rows with the reason and failed rows expandable; summary counts shown when done; with `navigator.onLine` false the import controls are disabled with an explanation; the watch card shows "Your watch says: maximum heart rate 200, resting 60, weight W, height H" with Use and Not now, Use calls `applyWatchProfile`, Not now hides it without calling; exactly one imported run shows a "View run" link to `/activities/<id>`, several show "View imported runs" to `/activities?import=<jobId>`; `filterNewFiles` drops files whose key is in `seen`; a link "Add a run manually" points to `/activities/new`.
- [ ] **Step 2: Run** `npx vitest run "src/app/(app)/import" src/lib/import/watch-folder.test.ts`; confirm failure.
- [ ] **Step 3: Implement** per `docs/03-app-flow.md` /import. `use-import.ts` owns the Worker (`new Worker(new URL("../../../lib/import/import.worker.ts", import.meta.url))`) and an `AbortController`. Labels have accessible names; status shown with text and icon, not colour alone.
- [ ] **Step 4: Run** the tests; pass; `npm run lint`, `npm run build` (in the cloud workspace).
- [ ] **Step 5: Commit** `feat(import): import page with drop zone, watch folder, progress and watch profile card`.

### Task 8: Manual run entry

**Files:** Create `src/lib/manual-activity.ts` (+ test), `src/app/(app)/activities/new/{page.tsx,new-run-form.tsx,actions.ts}` and tests.

**Interfaces:**

- Produces: `manualRunSchema` (Zod) over `{ date: "YYYY-MM-DD", time: "HH:mm", distanceKm: number > 0, duration: "h:mm:ss" or total seconds > 0, avgHr?, maxHr?, cadenceSpm?, ascentM?, runType?, perceivedEffort? 1..10, notes? max 2000 }` with avgHr ≤ maxHr and start not in the future in the profile time zone; `toActivityRow(input, timezone: string, userId: string)` returning the `activities` insert (source "manual", `elapsed_s` = `moving_s` = duration, `has_gps` false, name from `defaultActivityName`); server action `saveManualRun(prev: FormState, formData: FormData): Promise<FormState>` redirecting to `/activities/<id>` on success.

- [ ] **Step 1: Write failing tests.** Schema: distance 0, duration 0, a future date, avg HR 170 with max 160, effort 11 each rejected with the field named; a valid run passes; `toActivityRow` converts 06:30 in Africa/Johannesburg on 2026-11-07 to `2026-11-07T04:30:00.000Z`. Form: pace shown live ("5:00 /km" for 5 km in 25:00), inline errors, entered values kept after a server error; action returns "You already have a run at that time and duration" when the insert hits the unique index.
- [ ] **Step 2: Run** `npx vitest run src/lib/manual-activity.test.ts "src/app/(app)/activities/new"`; confirm failure.
- [ ] **Step 3: Implement** with the user-session client (RLS `activities_all`), not the admin client. Manual activities show no map or charts (Phase 3).
- [ ] **Step 4: Run** the tests; pass. **Step 5: Commit** `feat(activities): manual run entry`.

### Task 9: Real-file verification and docs

**Files:** Create `scripts/inspect-fit.ts`; modify `docs/02-technical-requirements.md` (section 3, only if the real export differs), `README.md`, `docs/completion.md`; add `tsx` as a dev dependency.

- [ ] **Step 1: Write `scripts/inspect-fit.ts`**: takes a path, runs `parseFit` and prints distance, moving time, record count, average HR and cadence, lap and segment counts, watch zone bounds and profile hints, and never writes anywhere. Run it against the synthetic fixture and confirm it prints the Task 2 numbers.
- [ ] **Step 2: Owner step (needs the owner):** `SUPABASE_SERVICE_ROLE_KEY` added to Vercel (Production and Preview) by the owner; the owner supplies the real run/walk file locally. Run the script on it and compare with Garmin Connect (distance, time, average HR, cadence). If a field name or layout differs from the fixture, fix `fit.ts` and the fixture builder together.
- [ ] **Step 3: Live checks on the deployed site:** import the real file (correct figures); import it again (shown as duplicate, no new row); import a text file renamed `.fit` (fails alone, others continue); import a generated 300-file zip (page stays responsive, progress moves, Cancel works); add a manual run (appears in the database); import the owner's real Garmin full-export zip and note its layout.
- [ ] **Step 4: Update** `docs/02` section 3 with the real export layout and watch folder path if different, add a "Phase 2: importing" section to `README.md` (how it works, the service role key lives only in Vercel, 25 MB limit), and add Phase 2 to `docs/completion.md`.
- [ ] **Step 5: Run** `npm run lint && npm run typecheck && npm test && npm run build`; all pass. **Commit** `docs: Phase 2 import pipeline notes and local FIT inspector`.

## Self-Review

- Spec coverage: F3 (drop zone, multi-file, watch folder with remembered handle and seen files, GPX/TCX, duplicates, failure isolation, no-GPS, original kept, run/walk, time_in_zone, profile block offered, Garmin ID, local time, no 1 Hz assumption, unsupported-browser fallback) → Tasks 2, 3, 4, 6, 7. F4 (zips, nested, progress, cancel, how-to steps) → Tasks 4, 7. F5 → Task 8. Splits, best efforts, zone seconds, route, `import_jobs`, signed upload → Tasks 1, 5, 6. Phase 2 acceptance (real file cross-check, re-import, corrupt file, 300-file zip, manual run, real export layout) → Task 9.
- Deviation from the phase prompt: fixtures are synthetic and the real file is checked locally and never committed, because it holds location and health data.
- Decisions the spec left open: weight from a watch file is shown but not stored until the body log exists; streams over 6 hours are thinned, not rejected; GPX/TCX cadence is doubled like FIT; `watchZoneBounds` is read only from six percent edges.
