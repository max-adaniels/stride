# Phase 7b: Delete a Run, Export My Data, Delete Everything Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner delete one run (rows and original file), download all their data as one zip built in the browser, and wipe all their data while keeping their sign-in.

**Architecture:** Two server actions do the deletes: `deleteActivity` uses the session client for the row and the admin client for the file, and `deleteEverything` uses the admin client after checking the user. The export is browser-only. A reader collects rows with the browser Supabase client and downloads originals from the private bucket, pure builders turn that into CSV, JSON and README text, and `fflate` zips it.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase JS (session, browser and admin clients), fflate 0.8, Vitest with Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-phase-7b-delete-and-export-design.md`

## Global Constraints

- Every query filters by `user_id`. Storage paths always start with `<user id>/`.
- Reads that can pass 1,000 rows page with `.range()` through `allRows` (from `src/lib/trends/load.ts`), ordered with an `id` tie-breaker.
- Originals live in bucket `fit-originals` at `<user id>/<file_sha256>.<source>`. Manual runs have `file_sha256` null.
- The admin client (`createSupabaseAdminClient`) is server-only and used only after `auth.getUser()` returns a user.
- `deleteEverything` deletes with the admin client from `activities`, `body_measurements`, `privacy_zones`, `import_jobs`, `ai_summaries`, `findings` and `profiles`, each with `.eq("user_id", userId)`. Child tables go through the cascade.
- Delete everything keeps the sign-in account. It ends with sign-out and a redirect to `/login`.
- Copy, verbatim from the spec:
  - "Delete this run? This removes the run, its analysis and its original file. It cannot be undone."
  - "Delete run" / "Cancel"
  - "Could not find that run"
  - "Could not delete the run. Try again."
  - "Reading your data…"
  - "Adding original files: N of M"
  - "Export ready."
  - "Export ready. N original files could not be added; README.txt lists them." (singular: "1 original file could not be added; README.txt lists it.")
  - "Could not export your data. Try again."
  - "This deletes all your runs, body entries, settings and original files. Your sign-in stays. Type DELETE to confirm."
  - "Could not delete everything. Try again."
  - "Type DELETE to confirm." (the server's reply to a wrong word)
- The export file name is `stride-export-<YYYY-MM-DD local date>.zip`.
- Web Worker fetches (if a worker is used) build URLs with `new URL(path, self.location.origin)`.
- Never commit or push without asking the owner. No attribution trailers.

## Review Focus

1. **A run whose original was never uploaded, or was already removed:** deleting it still succeeds. A missing file is not an error, and the run is gone. Test in Task 1.
2. **A storage folder with more than one page of files (over 100):** Delete everything removes them all, not just the first page. Test in Task 3.
3. **Notes containing commas, quotes or new lines, and empty values:** the CSV stays valid, with one record per run. Test in Task 4.
4. **A Delete everything sent without the exact word** (`"delete"`, `" DELETE "`, or empty): nothing is deleted, even if the client-side check is bypassed. Test in Task 3.
5. **Pressing Export twice, or leaving the page mid-export:** the button is disabled while it runs, and nothing is saved after an error. Test in Task 6.

---

### Task 1: `deleteActivity` server action

**Files:**

- Modify: `src/lib/body/fake-db.ts`. Add a fake `storage`: `storage.from(bucket)` with `remove(paths)`, `list(prefix, opts)` and `download(path)`, each answering from the queue `"storage:<method>"` and logging its calls under that key.
- Create: `src/app/(app)/activities/[id]/delete-action.ts`
- Test: `src/app/(app)/activities/[id]/delete-action.test.ts`

**Interfaces:**

- Produces: `deleteActivity(id: string): Promise<{ error: string }>`, with `"use server"`. On success it redirects to `/activities` (so it never returns); on failure it returns the error text.
- Produces: `makeFakeDb(...)` returns `{ db, from, calls, storage }`, where `db.storage` is the fake above.

- [ ] **Step 1: Write the failing tests.** Mock `@/lib/supabase/server`, `@/lib/supabase/admin`, `next/cache` and `next/navigation` (make `redirect` throw `"REDIRECT:/activities"`). Cases:
  - `removes the run and its original file`: the select returns `{ id, source: "fit", file_sha256: "abc" }` and the delete returns no error. Expect a delete on `activities` with `eq("id", id)` and `eq("user_id", "u1")`, admin `storage:remove` called with `[["u1/abc.fit"]]`, `revalidatePath` called for `/`, `/activities` and `/trends`, and the call rejecting with `REDIRECT:/activities`.
  - `skips the file for a manual run`: `file_sha256: null`, so `storage:remove` is not called and it still redirects.
  - `still finishes when the file is already gone`: remove answers `{ error: { message: "Not found" } }`, and it still redirects.
  - `says it cannot find another user's or an unknown run`: the select returns `data: null`, so it resolves `{ error: "Could not find that run" }` and no delete is called.
  - `rejects a non-UUID id`: `"abc"` resolves to `{ error: "Could not find that run" }`.
  - `reports a failed row delete`: the delete answers with an error, so it resolves `{ error: "Could not delete the run. Try again." }` and no storage call happens.
- [ ] **Step 2: Run them.** `npx vitest run "src/app/(app)/activities/[id]/delete-action.test.ts"`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement `deleteActivity`.**
  - Check `isUuid` (from `@/lib/activities/detail`) and `auth.getUser()`.
  - Select `id, source, file_sha256` with `.eq("id").eq("user_id").maybeSingle()`.
  - Delete with the session client.
  - Then admin `storage.from("fit-originals").remove([path])`, logging the error with `console.error` and not returning it.
  - Revalidate, then `redirect("/activities")`.
- [ ] **Step 4: Run them.** Expected: PASS (6).
- [ ] **Step 5: Commit** (only after the owner says to; see Global Constraints).

### Task 2: Delete button on the run page

**Files:**

- Create: `src/app/(app)/activities/[id]/delete-run-button.tsx` (client).
- Modify: `src/app/(app)/activities/[id]/page.tsx`. Render `<DeleteRunButton id={a.id} />` after the Edit button in the header button group.
- Test: `src/app/(app)/activities/[id]/delete-run-button.test.tsx`

**Interfaces:**

- Consumes: `deleteActivity` from Task 1.
- Produces: `DeleteRunButton({ id }: { id: string })`.

- [ ] **Step 1: Write the failing tests:**
  - `asks before deleting`: clicking "Delete" shows the confirmation text verbatim, and `deleteActivity` is not called.
  - `Cancel closes the question`: the confirmation text is gone and the Delete button is back.
  - `Delete run calls the action with the id`: `deleteActivity` is called with `"r1"`, and the button reads "Deleting…" and is disabled while pending.
  - `shows the error`: the mock resolves `{ error: "Could not delete the run. Try again." }` and a `role="alert"` shows it.
  - Axe: no violations with the confirmation open.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - The first button is "Delete" (`variant="secondary"`).
  - The confirmation is a `role="group"` with `aria-label="Delete this run"` holding the text, "Delete run" (problem colour) and "Cancel".
  - Focus moves to "Cancel" when the confirmation opens.
  - Use `useTransition` to call the action.
- [ ] **Step 4: Run them, plus `page.test.tsx` and `client-props.test.tsx`.** Add `DeleteRunButton` to the client-component list in `client-props.test.tsx`. Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 3: `deleteEverything` server action

**Files:**

- Create: `src/app/(app)/settings/data-actions.ts`
- Test: `src/app/(app)/settings/data-actions.test.ts`

**Interfaces:**

- Consumes: the fake `storage` from Task 1.
- Produces: `deleteEverything(confirm: string): Promise<{ error: string }>`, with `"use server"`. On success it signs out and redirects to `/login`.
- Produces: `DELETE_TABLES = ["activities","body_measurements","privacy_zones","import_jobs","ai_summaries","findings","profiles"] as const` (exported for the test).

- [ ] **Step 1: Write the failing tests:**
  - `refuses anything but DELETE`: for each of `"delete"`, `" DELETE "` and `""`, it resolves `{ error: "Type DELETE to confirm." }`, and neither the admin `from` nor storage is called.
  - `deletes every table for this user with the admin client`: for each name in `DELETE_TABLES`, the admin fake logged `delete` and `eq("user_id","u1")`.
  - `removes every stored file across pages`:
    - `storage:list` answers page 1 with 100 names `f0…f99`, page 2 with 3 names, then `[]`.
    - Expect `list("u1", { limit: 100, offset: 0 })` and then `offset: 100`.
    - Expect `remove` called with full paths (`"u1/f0"` and so on) covering all 103.
  - `signs out and goes to Login`: the session `auth.signOut` was called, and it rejects `REDIRECT:/login`.
  - `stops on a failed row delete`: `profiles` answers with an error, so it resolves `{ error: "Could not delete everything. Try again." }` and storage is not called.
  - `requires a signed-in user`: no user resolves `{ error: "Not signed in" }`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `deleteEverything`.**
  - Compare strictly with `"DELETE"`.
  - Delete the tables in the `DELETE_TABLES` order.
  - Collect all file names first, paging the offset 100 at a time until a page returns fewer than 100. Then `remove` them in batches of 100. (Removing while paging would shift the offsets and skip files.)
  - Then `signOut()` and `redirect("/login")`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 4: Export builders (pure)

**Files:**

- Create: `src/lib/data/export-files.ts`
- Test: `src/lib/data/export-files.test.ts`

**Interfaces:**

- Produces:
  - `toCsv(header: string[], rows: (string | number | null)[][]): string`. Fields containing `,`, `"`, `\n` or `\r` are quoted with doubled quotes, null becomes empty, lines end with `\r\n`, and there is a trailing newline.
  - `activitiesCsv(rows: ExportActivity[], timeZone: string): string`
  - `bodyCsv(rows: BodyEntry[]): string`
  - `readme(o: { exportedOn: string; missing: { name: string; date: string }[] }): string`
  - `buildZip(files: Record<string, Uint8Array | string>): Uint8Array`, using fflate `zipSync` with strings encoded as UTF-8.
  - `type ExportActivity`, which picks from `activities`: `id, started_at, name, run_type, distance_m, moving_s, elapsed_s, avg_pace_s_per_km, avg_hr, max_hr, ascent_m, perceived_effort, notes, source, file_sha256`.

- [ ] **Step 1: Write the failing tests:**
  - `toCsv quotes commas, quotes and new lines`: the row `["a,b", 'say "hi"', "l1\nl2", null, 3]` gives `"a,b","say ""hi""","l1\nl2",,3`.
  - `activitiesCsv header`:
    - The header is exactly `Date,Name,Run type,Distance (km),Moving time,Elapsed time,Average pace (/km),Average heart rate,Max heart rate,Elevation gain (m),Perceived effort,Notes,Source,Id`.
    - The local date is in the time zone (a run at `2026-12-07T23:30:00Z` in `Europe/Berlin` gives `2026-12-08`).
    - Distance `3720` gives `3.72`, moving `1905` gives `31:45`, pace `512` gives `8:32`.
  - `bodyCsv header`: `Date,Weight (kg),Body fat (%),Resting heart rate,Note`.
  - `readme lists missing originals`: it contains `"Original files not included:"` and `"2026-12-07 Evening run"`. With none missing, that line is absent. It always contains the units line `"Distances are in metres, times in seconds, heart rate in beats per minute, weight in kg."`
  - `buildZip round-trips`: `unzipSync(buildZip({"a.txt":"hé","b.bin":new Uint8Array([1,2])}))` gives the same bytes back.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Reuse the existing duration and pace formatters if `src/lib/format` has them (check first). Otherwise use `m:ss` / `h:mm:ss`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 5: Export reader

**Files:**

- Create: `src/lib/data/export-read.ts`
- Test: `src/lib/data/export-read.test.ts`

**Interfaces:**

- Consumes: `allRows` and `Page` from `src/lib/trends/load.ts`, and everything from Task 4.
- Produces:
  - `EXPORT_TABLES = ["profiles","activities","activity_laps","activity_splits","activity_segments","best_efforts","findings","ai_summaries","import_jobs","body_measurements","privacy_zones"] as const`
  - `collectExport(db: SupabaseClient, userId: string, today: string, onProgress: (text: string) => void): Promise<{ files: Record<string, Uint8Array | string>; missing: number }>`.
  - It throws on any table or stream read error. Original download errors are collected into `missing`.

- [ ] **Step 1: Write the failing tests (fake db plus fake storage):**
  - `reads every table for this user, paged`: each name in `EXPORT_TABLES` got `eq("user_id","u1")` and `range(0, 999)`, and `files["data/activities.json"]` parses to the rows.
  - `writes one stream file per run`:
    - `activity_streams` is read per activity id with `eq("activity_id", id)` and `eq("user_id","u1")`.
    - It produces `data/streams/<id>.json`.
  - `adds originals and reports progress`:
    - Two runs with a hash and one manual run give two `storage:download` calls, `u1/<sha>.<source>`.
    - The files `originals/<sha>.<source>` are present.
    - `onProgress` got `"Reading your data…"`, `"Adding original files: 1 of 2"` and `"Adding original files: 2 of 2"`.
  - `lists a missing original and keeps going`: one download errors, so `missing` is 1, `README.txt` names that run, and the other original is present.
  - `stops on a table read error`: `findings` errors, so it rejects.
  - It writes `activities.csv`, `body.csv` and `README.txt`. The profile's `timezone` sets the CSV time zone, falling back to `"UTC"`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - Order each table by `id` (`activities` by `started_at` and then `id`).
  - Download with `db.storage.from("fit-originals").download(path)` and convert the Blob with `new Uint8Array(await blob.arrayBuffer())`.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit** (after asking).

### Task 6: "Your data" section in Settings

**Files:**

- Create: `src/app/(app)/settings/your-data.tsx` (client).
- Modify: `src/app/(app)/settings/page.tsx`. Render `<YourData userId={auth.user.id} today={<local date in profile time zone>} />` between `SettingsForm` and the Sign out form, inside a `border-t` block headed `<h2>Your data</h2>`.
- Modify: `src/app/(app)/client-props.test.tsx`. Add `YourData` to the client-component list.
- Modify: `docs/completion.md`. Add the Phase 7b row and section, and set the Next step to Phase 7c.
- Test: `src/app/(app)/settings/your-data.test.tsx`

**Interfaces:**

- Consumes: `collectExport` (Task 5), `buildZip` (Task 4), `deleteEverything` (Task 3) and `createSupabaseBrowserClient`.
- Produces: `YourData({ userId, today }: { userId: string; today: string })`.

- [ ] **Step 1: Write the failing tests.** Mock `collectExport`, `buildZip` and `deleteEverything`, and stub `URL.createObjectURL` and an anchor click.
  - `exports and saves the zip`:
    - Clicking "Export my data" disables the button and shows the progress text in `role="status"`.
    - Then it shows "Export ready.", saves an anchor with `download="stride-export-2026-12-10.zip"`, and re-enables the button.
  - `says how many originals are missing`: `missing: 2` gives "Export ready. 2 original files could not be added; README.txt lists them." and `missing: 1` gives the singular form.
  - `shows the error and saves nothing`: `collectExport` rejects, so "Could not export your data. Try again." appears and `createObjectURL` is not called.
  - `Delete everything needs the exact word`:
    - The panel shows the copy verbatim.
    - The "Delete everything" submit is disabled for `""` and `"delete"`, and enabled for `"DELETE"`.
    - Submitting calls `deleteEverything("DELETE")`.
  - `shows a delete error`: the mock resolves `{ error: "Could not delete everything. Try again." }`, which shows as `role="alert"`.
  - Axe: no violations with the panel open.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement it.**
  - "Export my data" is a `secondary` button. "Delete everything" opens the panel, using the problem colour.
  - The panel input is labelled "Type DELETE to confirm", with "Cancel".
  - Revoke the object URL after the click.
- [ ] **Step 4: Run them, plus `settings/page.test.tsx` and `client-props.test.tsx`.** Expected: PASS.
- [ ] **Step 5: Full checks.** Run `npm run lint`, `npm run typecheck`, `npx prettier --check` on changed files, `npm test`, `npm run build` and `npm run test:e2e`. Expected: all clean or passing. Record the test count in `docs/completion.md`.
- [ ] **Step 6: Commit** (after asking).
