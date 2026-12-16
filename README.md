# Stride

Stride is my own running log and coach. I run with a Garmin Forerunner 55, and after each run I import it into Stride to see the route on a map, how it compares with my earlier runs, and a plain verdict on what went well, what went wrong and what to change next time.

It is a private, single-user app: only I can sign in, and there are no social features.

Live: https://stride-vert-psi.vercel.app/ (create an account with your email to try it)

## Why I built it

Garmin Connect gives me plenty of numbers but says very little about what they mean. Strava is built for sharing a feed with other people, not for coaching me. I wanted something in between: an app that reads my watch data and tells me honestly how a run went, with the evidence behind every point so I can check it.

Most of my runs are run/walk sessions, so it also had to understand walk breaks. Stride judges pace, fade, heart-rate drift and cadence on the running stretches only, and tracks how much of each session I spend running as a sign of progress.

The question I mainly want answered is simple: am I getting fitter? So every run is compared with similar earlier runs, my personal bests and my times on the same route.

## What it does

- **Import** runs from the watch over USB, from a Garmin Connect export zip, or as single `.fit`, `.gpx` or `.tcx` files, plus manual entry. Duplicates are skipped.
- **Run page:** headline stats, pace, heart-rate, elevation and cadence charts, a route map coloured by pace or heart rate, splits, laps, run/walk segments and heart-rate zones.
- **Coaching:** a verdict (Strong, Solid, Needs attention or Not enough data) with findings sorted into what to improve, what went well and what is worth knowing. Every finding shows the numbers it is based on.
- **Comparison:** each run against my most recent and best similar runs, the average of my last five, my times on the same route, and new personal bests (1 km, 1 mile, 5 km, 10 km, longest).
- **Compare any two runs** side by side, with a pace-per-km chart of both.
- **Dashboard and trends:** this week against last week, the last eight weeks, my latest run, personal bests, and charts of pace, heart rate, distance and weight over time with plain notes on what changed.
- **Body log and weekly streak:** weight, body fat and resting heart rate, plus a streak of weeks with at least one run and a flame that grows with the week's running.
- **Privacy zones:** up to ten circles (around home, say). Any part of a route inside one is cut out on the server before a map or route picture reaches the browser.
- **My data:** export everything as one zip (tables, streams and the original watch files), delete a run, or delete everything.
- **Installs on my phone** from the browser, with its own icon. Pages I have already opened still load with no signal, under an "Offline, showing saved data" bar.

## How it works

- **Stack:** Next.js 15 (App Router), React 19, TypeScript and Tailwind 4, with Supabase (Postgres, auth and storage) and Vercel hosting. Charts use Recharts and maps use MapLibre.
- **Files are read in the browser.** A Web Worker unzips, parses and hashes each file, then sends one run at a time to the server. That keeps uploads small and the server light.
- **Coaching is rules first.** The analysis engine in `src/lib/analysis/` is a set of plain, tested rules with thresholds I can read and change in one config file, rather than a black box.
- **Your data stays yours.** Anyone can create an account with an email and password (the email is confirmed once, at sign-up), and row-level security in the database stops one account reading or writing another's rows. Sign-in, sign-up and every write are rate-limited. Real watch files never go into this repository; the tests use a synthetic file.
- **Locked-down pages.** Every page sends a Content-Security-Policy with a fresh nonce, allowing only Stride's own scripts and letting the browser talk only to Stride, the database and the map tiles. Framing, sniffing and unused browser features are already switched off.
- **Offline reading** is a small hand-written service worker in `public/sw.js`: pages come from the network first, and a saved copy is used only when the network fails. Signing out deletes every saved page.
- **Built in phases**, each planned, test-driven and reviewed before merging. The plans and design notes are in `docs/`, and `docs/completion.md` records what was built and checked in each phase.

## Running it yourself

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in (see below).
3. `npm run dev`, then open http://localhost:3000
4. Checks: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run build`, `npm run test:e2e`
5. Signed-in journeys (needs Docker): `npx supabase start`, then `npm run test:journeys`. They register and sign in a made-up account on the local database only, never the live one.

Environment variables (Vercel project settings, and `.env.local` locally):

| Name                            | Where it comes from                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase, Project Settings, API                                                               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, Project Settings, API Keys (legacy `anon`)                                          |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase, API Keys, legacy `service_role`. Server only; never paste it into chat or commit it |
| `NEXT_PUBLIC_MAPTILER_KEY`      | MapTiler, API Keys. Restrict it to your site's address; without it maps use OpenStreetMap     |

Supabase setup, once:

1. Apply the migrations in `supabase/migrations` (schema, row-level security, the `fit-originals` storage bucket and the analysis functions).
2. Authentication, URL Configuration: set **Site URL** to the deployed address and add `<site>/auth/confirm` to the redirect URLs.
3. Authentication, Sign In / Providers: Email on, **Allow new users to sign up** on, **Confirm email** on, minimum password length 8.
4. Authentication, Emails: paste `supabase/templates/confirmation.html` into "Confirm signup" and `supabase/templates/recovery.html` into "Reset password". Their links go to `/auth/confirm`, so they work in any browser.
5. Authentication, Emails, SMTP: set up your own email sender. Supabase's built-in one sends only a few emails an hour, which is not enough for open sign-up.
6. Remove `OWNER_EMAIL` from the Vercel project; it is no longer used.

An account made with the old magic link has no password: use "Forgot password?" on the sign-in page to set one.

Check a watch file without importing it: `npx tsx scripts/inspect-fit.ts path/to/file.fit`, or see its coaching findings with `npx tsx scripts/analyse-fit.ts path/to/file.fit`. Both write nothing.

## Backing up my data

Supabase's free plan keeps no backups I can download or restore, so the backup is mine to make:

1. Once a month, and before any risky change, open Settings, Your data, and choose **Export my data**.
2. Keep the zip somewhere other than this laptop as well (a cloud drive or a USB stick).

To restore, import the original watch files from the zip's `originals` folder on the Import page: every run, its analysis and its comparisons are rebuilt from them. Manual runs, the body log and settings are in the zip's CSV and JSON files to re-enter.

## Still to come

Journey tests with a test sign-in and a last round of speed and accessibility checks. Automatic Garmin sync and a race goal mode are ideas for later. I decided against the AI-written summary: it is the only part that would need a paid service.
