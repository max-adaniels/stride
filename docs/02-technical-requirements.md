# 02 Technical Requirements: Stride

## 1. Stack (all decisions, with reasons)

| Layer                  | Choice                                                                   | Reason                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Framework              | Next.js 15 (App Router), TypeScript                                      | One codebase for pages and server routes; strong tooling; works well with coding agents                             |
| Styling and components | Tailwind CSS + shadcn/ui (Radix primitives)                              | Accessible components out of the box (focus, keyboard, ARIA)                                                        |
| Database               | PostgreSQL on Supabase                                                   | Real SQL, row-level security, auth and file storage in one place, free tier fits one user                           |
| Auth                   | Supabase Auth, email and password, email confirmed at sign-up            | Anyone can register; row-level security keeps each account's data apart                                             |
| File storage           | Supabase Storage, private bucket `fit-originals`                         | Keeps originals for re-analysis and export                                                                          |
| FIT parsing            | `@garmin/fitsdk` (Garmin's official JavaScript SDK)                      | Official, handles Garmin's message types and scaling                                                                |
| Zip reading            | `fflate`                                                                 | Small, fast, works in browsers and Web Workers                                                                      |
| GPX/TCX parsing        | `fast-xml-parser`                                                        | Simple, no dependencies                                                                                             |
| Maps                   | MapLibre GL JS with MapTiler vector tiles                                | Open-source renderer, smooth on phones, free tier; OpenStreetMap raster tiles used only in local development        |
| Charts                 | Recharts with LTTB downsampling to about 600 points                      | Easy React integration; downsampling keeps long runs smooth                                                         |
| Analysis engine        | Pure TypeScript module `lib/analysis`, no network calls                  | Deterministic, unit-testable, versioned                                                                             |
| AI summary             | Anthropic API, model `claude-haiku-5-5`, called from a server route only | Cheap, fast; key never reaches the browser                                                                          |
| Validation             | Zod                                                                      | Shared request/response validation                                                                                  |
| Tests                  | Vitest (unit), Playwright (end-to-end)                                   | Standard                                                                                                            |
| Hosting                | Vercel (app) + Supabase (data), EU Frankfurt region                      | Zero-ops, free or near-free for one user; no South African Supabase region is assumed to exist (see open questions) |
| Source control and CI  | GitHub + GitHub Actions (lint, typecheck, test on every push)            | Standard                                                                                                            |

## 2. Where work happens

- **In the browser (Web Worker):** unzip, read FIT/GPX/TCX, convert to the app's normalised activity shape. Reasons: Vercel functions limit request bodies to about 4.5 MB, a full Garmin export can be hundreds of MB, and parsing in a worker keeps the server light.
- **Browser to server:** the worker sends one normalised activity at a time (JSON, with streams at the watch's own recording interval, capped at 6 hours) to `POST /api/activities/import`. The original file is uploaded directly to Supabase Storage using a signed upload URL.
- **On the server:** validate, de-duplicate, store, compute splits, best efforts and heart-rate zones, run the analysis engine, store findings.
- **AI summary:** server route `POST /api/ai/summary`.

## 3. Reading Garmin data (facts the parser must respect)

- FIT files contain `session` (whole activity), `lap`, `record` (per-sample), and `device_info` messages.
- Latitude and longitude are stored as semicircles; degrees = semicircles × (180 / 2³¹).
- Running cadence in FIT is steps per minute for one foot; the app stores and displays **steps per minute = 2 × recorded cadence (plus the fractional part)**.
- Use `enhanced_speed` and `enhanced_altitude` when present, else `speed` and `altitude`.
- Moving time is `total_timer_time` from the session; elapsed time is `total_elapsed_time`.
- Treadmill and indoor runs have no coordinates; mark `has_gps = false`.
- Elevation on this watch may come from GPS rather than a barometer, so ascent figures are approximate; the UI labels elevation "approximate" and rules do not depend on it heavily.
- Importer must scan zips recursively for `.fit` files, because Garmin's account export nests zips. The exact export layout should be confirmed against a real export during phase 2.
- Watch folder: when the watch is plugged in by USB it shows as a drive (or as a portable device on some systems) containing `GARMIN/Activity/*.fit`. The exact path should be confirmed on the owner's computer.
- Garmin Connect single-activity export: on the Connect website, open the activity, use the gear/menu, choose "Export Original". The result is a zip containing one FIT file.
- Full export: Garmin account "Export Your Data" request; Garmin emails a link.

### Confirmed from a real Forerunner 55 file (product `fr55`, firmware 11.03)

- The file is named `<Garmin activity ID>_ACTIVITY.fit` when exported from Garmin Connect.
- Messages present: `file_id`, `device_info`, `sport`, `session`, `lap`, `record`, `split`, `split_summary`, `time_in_zone`, `user_profile`, `activity`, plus many unnamed messages that the parser ignores.
- `record` messages arrive every 1 to 14 seconds (median 5): the "smart recording" setting. A 43-minute run produced 546 records. Splits, drift and best efforts must be computed from timestamps and distance with interpolation, never by counting samples.
- Each record had GPS position, distance, altitude, speed, heart rate and cadence.
- Laps were automatic, one per 1,000 m, plus a short final lap.
- `split` messages carry types `rwd_run`, `rwd_walk` and `rwd_stand` (the watch's run/walk detection) with distance, time, speed and heart rate. `split_summary` totals them.
- `time_in_zone` carries the watch's own zone boundaries (as percent of maximum heart rate), maximum heart rate and resting heart rate, per lap and for the session.
- `user_profile` carries weight, height, sex and resting heart rate; `activity.local_timestamp` minus the UTC timestamp gives the local time offset.
- Cadence is stored per leg: session average 67 strides per minute with fractional part 0.6875, so about 135 steps per minute including walking.
- The sample file's recorded elevation is whole metres.

## 4. Import rules

- Duplicate detection, in order: (1) SHA-256 of file contents matches an earlier import; (2) same start time within 5 seconds and duration within 5 seconds.
- Import processes files sequentially in the worker (concurrency 1) with a progress callback; the owner can cancel.
- Failure of one file is recorded and the batch continues.
- Import job results are stored in `import_jobs` (see file 05).

## 5. Authentication and security

- Email and password through Supabase Auth. Registration sends a confirmation email; an unconfirmed account cannot sign in. Email links carry a token hash to `/auth/confirm` (`verifyOtp`), so they work in any browser.
- Sign-in, register, forgot-password and resend messages never reveal whether an email has an account.
- Password reset works only in the session a reset link opened (a 15-minute `stride-recovery` cookie).
- Server middleware sends signed-out visitors to `/login` and signed-in users away from the sign-in pages.
- A database trigger creates each new account's `profiles` row.
- Rate limits are counted in Postgres (`hit_rate_limit`, fixed windows, service role only) and fail open:

  | Bucket   | Applies to                                     | Per          | Limit       |
  | -------- | ---------------------------------------------- | ------------ | ----------- |
  | sign-in  | sign-in                                        | IP           | 10 / 5 min  |
  | register | register                                       | IP           | 5 / hour    |
  | email    | forgot password, resend confirmation           | IP and email | 3 / hour    |
  | import   | upload URL, import, import jobs, watch profile | user         | 3000 / hour |
  | analyse  | check a run, check all runs again              | user         | 300 / hour  |
  | write    | every other save, edit and delete              | user         | 120 / min   |

  Over a limit, forms say "Too many attempts. Try again in a few minutes." and the API answers 429 with `Retry-After`.

- Row-level security on every table: `user_id = auth.uid()`.
- All API routes validate input with Zod and require a valid session.
- Secrets (`SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`) only in server environment variables; never prefixed `NEXT_PUBLIC_`.
- `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy: same-origin`, HTTPS only (HSTS).
- Rate limit `/api/ai/summary` to 20 calls per hour.
- Map tile key restricted to the app's domain in the MapTiler dashboard.
- Uploaded files: size limit 25 MB each; must parse as FIT/GPX/TCX or be rejected; never executed.
- Dependency updates monthly; `npm audit` in CI.

## 6. Privacy and legal

- The data is personal health and location information. The owner is its only subject and user, so the main duties are security and minimising sharing. Under POPIA (South Africa), data hosted outside the country means a cross-border transfer; for personal use by the data subject this is low risk, and the choice of EU region is documented here as accepted.
- If friends are ever added (not planned), consent, a privacy notice and an access/deletion process would be needed before launch.
- The AI summary sends only aggregated statistics and finding codes: no coordinates, no name, no email, no timestamps more precise than the date.
- Delete and export features (F14) cover data-subject rights.
- No analytics or advertising trackers.

## 7. Performance targets

- Dashboard and activity list: first meaningful paint under 2 s on a mid-range phone on 4G, with 1,000 activities.
- Activity detail with a 3-hour run: charts interactive under 3 s.
- Single FIT import (1 hour run): under 3 s end to end.
- Bulk import of 500 files: completes without freezing the UI; the progress bar updates at least every second.
- Streams loaded only on the activity detail page, never in list queries.

## 8. Accessibility

- Target WCAG 2.2 AA.
- All information carried by colour (pace colouring, heart-rate zones, finding kinds) also has a text or icon equivalent.
- Charts have a visually hidden data summary and the splits table as the accessible alternative.
- Keyboard operable: every action reachable without a mouse; visible focus ring.
- Minimum tap target 44 × 44 px.

## 9. Browser and device support

- Latest two versions of Chrome, Edge, Safari (macOS and iOS), Firefox, Android Chrome.
- "Import from watch folder" uses the File System Access API, available in Chromium desktop browsers only; other browsers get the multi-file picker.
- Minimum viewport 360 px wide.

## 10. Environments and configuration

| Environment | Purpose          | Notes                                                       |
| ----------- | ---------------- | ----------------------------------------------------------- |
| Local       | Development      | Supabase CLI local stack; OSM raster tiles                  |
| Preview     | Per pull request | Vercel preview + a separate Supabase project with test data |
| Production  | The owner's app  | Vercel + Supabase project `stride-prod`                     |

Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_MAPTILER_KEY`, `ANTHROPIC_API_KEY`.

## 11. Backups and observability

- Supabase daily backups (point-in-time recovery if the plan allows; otherwise a weekly `pg_dump` via GitHub Action to private storage).
- Errors logged to Vercel logs; Sentry optional (later).
- Analysis engine writes its `engine_version` with every result.

## 12. Cost expectation

Near zero for one user on free tiers; AI summaries cost a fraction of a cent each. Free-tier terms can change, so check before launch.

## 13. Decided versus open

**Decided:** everything in the table in section 1, parsing in the browser, single owner, EU region, rules-first coaching.
**Open (to verify, not blocking):**

1. Exact layout of the Garmin full-export zip and the watch's folder path (confirm with real files in phase 2).
2. Whether Supabase's free plan offers adequate backups for the owner's comfort.
3. MapTiler free-tier terms for a private personal app.
4. Which FIT fields the Forerunner 55 records on the owner's runs (the parser treats every field as optional).
