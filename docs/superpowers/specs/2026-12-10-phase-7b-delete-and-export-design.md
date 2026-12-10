# Phase 7b: delete a run, export my data, delete everything (F14)

## Intent

The owner wants full control over their own data ("As the owner, I want control over my data", F14). They should be able to remove one run, take everything away in one file, and wipe the app clean, without help and without leftovers.

## Goals

1. **Delete a run.** A Delete button on the run page asks for confirmation. It then removes the run, everything stored with it (laps, splits, segments, streams, best efforts, findings and AI summary, all removed through `on delete cascade`) and its original file in Storage.
2. **Export my data.** Settings gets an "Export my data" button that downloads one zip with:
   - the runs as CSV and JSON;
   - every other table the owner has;
   - every original watch file.
3. **Delete everything.** Settings gets a "Delete everything" button. It works only after the owner types `DELETE`. It removes every row the owner has in every table and every file in their Storage folder, then signs them out and returns them to Login.

## Non-goals

- Editing a run. It is already built (`/activities/[id]/edit`) and already re-runs the analysis when the run type changes. 7b does not touch it.
- Bulk delete from the activities list (the app flow says "bulk none in v1").
- Importing an export back in.
- Undo or a trash bin. Deletes are final, and the confirmation step is the safety net.

## Anti-goals

- A delete that leaves pieces behind: a run gone from the list while its original file stays in Storage, or "Delete everything" that misses a table.
- An export that silently drops data. If a file or a page fails, the owner is told what is missing; the app never says "done" while something is missing.
- A deleted sign-in account. The owner keeps their login (decided: "Keep my sign-in").
- Any other user's rows or files touched. Every query filters by `user_id`, and Storage paths always start with `<user id>/`.

## Constraints

- Vercel caps a function response at about 4.5 MB and runs for about 60 seconds. A full Garmin history can be hundreds of MB, so the zip cannot be built on the server.
- Storage bucket `fit-originals` is private. Its policies allow the owner to select and insert in their own folder, but not delete. Originals live at `<user id>/<file_sha256>.<source>`, where `source` is `fit`, `gpx` or `tcx`. Manual runs have no file (`file_sha256` is null).
- Reads that can pass 1,000 rows page with `.range()` and an `id` tie-breaker (the existing `allRows` helper).
- Server actions follow the existing pattern (`settings/actions.ts`, `body/actions.ts`). The service-role admin client (`src/lib/supabase/admin.ts`) is used only on the server, and only after the signed-in user is checked.
- `fflate` is already a dependency.
- Copy style matches the app: plain sentences, sentence case, no exclamation marks.

## Approaches considered

1. **Build the zip in the browser (chosen).** The browser reads the owner's rows with the browser Supabase client, where row-level security applies. It downloads each original from the private bucket the same way, zips everything with `fflate`, and saves it. It works at any size with no server limit. The cost is that a very large export is held in memory while it is built.
2. **Build it on the server and return a link.** One click for the owner, but a large history would hit the ~60 second limit and fail exactly when it matters.
3. **Two downloads** (a small data zip from the server, plus the originals separately). Simpler, but it splits what F14 says is one zip.

The owner chose approach 1.

## Decisions

1. **Delete a run.**
   - The Delete button sits on the run detail page, next to Edit. It opens an inline confirmation: "Delete this run? This removes the run, its analysis and its original file. It cannot be undone." with buttons "Delete run" and "Cancel".
   - A server action `deleteActivity(id)` does the work:
     1. Check the id is a UUID and the user is signed in.
     2. Read the row (`id`, `source`, `file_sha256`) filtered by `id` and `user_id`. If there is none, return "Could not find that run".
     3. Delete the row with the user's session client. Row-level security and the `user_id` filter both apply, and the cascades remove the child rows.
     4. If `file_sha256` is set, remove `<user id>/<file_sha256>.<source>` with the admin client. Deleting a file that is already gone is not an error.
     5. Revalidate `/`, `/activities` and `/trends`, then redirect to `/activities`.
   - If the row delete fails, nothing else happens and the owner sees "Could not delete the run. Try again." If the row is deleted but the file delete fails, the run is still gone (the row matters most). The failure is logged on the server, and "Delete everything" will remove the leftover file later.
   - Personal bests are derived from the remaining runs, so they update without extra work. The weekly streak and other Dashboard numbers update the same way.
2. **Export my data.**
   - The export section in Settings is a client component. Pressing "Export my data" reads everything with the browser Supabase client, paged with `.range()` and filtered by `user_id`.
   - Each original is downloaded with `storage.from("fit-originals").download(path)`.
   - The zip is built with `fflate` and saved as `stride-export-<local date>.zip` through an object URL.
   - While it works, the button is disabled and a `role="status"` line shows the stage: "Reading your data…", then "Adding original files: 12 of 40", then "Export ready." or the error.
3. **Zip layout.**
   - `README.txt`: what each file holds, the export date, and the units (metres, seconds, beats per minute, kg).
   - `activities.csv`: one row per run. Columns: date (local), name, run type, distance km, moving time, elapsed time, average pace, average heart rate, max heart rate, elevation gain, perceived effort, notes, source, id.
   - `body.csv`: date, weight kg, body fat %, resting heart rate, note.
   - `data/<table>.json`: every row the owner has, as stored, for `profiles`, `activities`, `activity_laps`, `activity_splits`, `activity_segments`, `best_efforts`, `findings`, `ai_summaries`, `import_jobs`, `body_measurements` and `privacy_zones`.
   - `data/streams/<activity id>.json`: one stream per file, so no single huge string is built in memory.
   - `originals/<file_sha256>.<source>`: each original as uploaded.
   - CSV fields are quoted when needed, and the files are UTF-8 with a header row.
4. **Missing originals.** If an original cannot be downloaded (missing or a network error), the export still finishes. `README.txt` lists the runs whose originals were not included, and the status line says "Export ready. 2 original files could not be added; README.txt lists them." Any other read error stops the export with "Could not export your data. Try again." and no file is saved.
5. **Delete everything.**
   - A "Delete everything" button opens an inline panel: "This deletes all your runs, body entries, settings and original files. Your sign-in stays. Type DELETE to confirm." It has a text input and a "Delete everything" button, disabled until the input is exactly `DELETE`, plus "Cancel".
   - The server action `deleteEverything(confirm)` checks `confirm === "DELETE"` again on the server, then:
     1. Deletes all rows for the user from `activities` (the cascades remove child rows), `body_measurements`, `privacy_zones`, `import_jobs`, `ai_summaries`, `findings` and `profiles`, each filtered by `user_id`.
     2. Lists every object under `<user id>/` in `fit-originals` (paged) and removes them in batches with the admin client.
     3. Signs out and redirects to `/login`.
   - Rows go first. If a row delete fails, it stops and says "Could not delete everything. Try again." Pressing it again is safe, because each step is idempotent.
6. **After Delete everything.** Signing back in gives the app's normal first-run state: an empty Dashboard and a profile created as on first sign-in. Nothing extra is needed if the existing code already handles a missing profile; the builder checks this.
7. **Placement in Settings.** A "Your data" section near the end of Settings, above Sign out, holds both controls. Delete everything gets the problem (red) colour.
8. **Tests.**
   - `deleteActivity`: removes the row and the file; skips the file for manual runs; does nothing for another user's or an unknown id.
   - `deleteEverything`: refuses anything but `DELETE`; deletes every table by `user_id`; removes every listed file across pages.
   - Export: the CSV builder escapes quotes, commas and new lines; the zip holds the layout above; a missing original is listed in the README.
   - E2E: the signed-out redirect still applies to Settings.

## Settled after the builder check (my calls)

- **Which client deletes rows in Delete everything:** the admin client, after the signed-in user is checked, with every delete filtered by `user_id`.
  - Row-level security gives the owner no delete right on `findings` or `import_jobs`. A session-client delete there would match 0 rows and raise no error.
  - The admin client avoids that and needs no migration.
  - The test asserts that each table's delete is called with `user_id`, and that the admin client is used.
- **`activity_streams`, laps, splits, segments and best efforts in Delete everything:** these are removed by the cascade from `activities`, on purpose.
- **A stream that fails to read during export:** counts as a read error, so the export stops, as decision 4 says. Only original files are skipped and listed.
- **The profile after Delete everything:** `auth/callback/route.ts` upserts the profile row on every sign-in. Because Delete everything signs the owner out, the next sign-in recreates it with defaults. Nothing extra is needed.
- **Original file paths:** every row with a `file_sha256` was uploaded with `source` as its extension (`run-import.ts` passes `item.kind`, which is `fit`, `gpx` or `tcx`). So `<user id>/<file_sha256>.<source>` is the exact path. Manual runs have no hash.

## Left to the builder

- The exact page sizes for export reads and file-removal batches.
- Whether the export runs in a Web Worker. Not required; do it if the main thread visibly stalls on a large zip. A worker must build fetch URLs with `new URL(path, self.location.origin)`.
- Visual details of the confirmation panels, using the existing `Button` and card styles.
