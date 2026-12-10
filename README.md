# Stride

Stride is my own running log and coach. I run with a Garmin Forerunner 55, and after each run I import it into Stride to see the route on a map, how it compares with my earlier runs, and a plain verdict on what went well, what went wrong and what to change next time.

It is a private, single-user app: only I can sign in, and there are no social features.

Live: https://stride-vert-psi.vercel.app/ (sign-in is locked to my account)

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

## How it works

- **Stack:** Next.js 15 (App Router), React 19, TypeScript and Tailwind 4, with Supabase (Postgres, auth and storage) and Vercel hosting. Charts use Recharts and maps use MapLibre.
- **Files are read in the browser.** A Web Worker unzips, parses and hashes each file, then sends one run at a time to the server. That keeps uploads small and the server light.
- **Coaching is rules first.** The analysis engine in `src/lib/analysis/` is a set of plain, tested rules with thresholds I can read and change in one config file, rather than a black box.
- **My data stays mine.** Sign-in is an emailed magic link locked to one address, and row-level security in the database stops anyone else reading or writing my rows. Real watch files never go into this repository; the tests use a synthetic file.
- **Built in phases**, each planned, test-driven and reviewed before merging. The plans and design notes are in `docs/`, and `docs/completion.md` records what was built and checked in each phase.

## Running it yourself

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in (see below).
3. `npm run dev`, then open http://localhost:3000
4. Checks: `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm test`, `npm run build`, `npm run test:e2e`

Environment variables (Vercel project settings, and `.env.local` locally):

| Name                            | Where it comes from                                                                           |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase, Project Settings, API                                                               |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, Project Settings, API Keys (legacy `anon`)                                          |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase, API Keys, legacy `service_role`. Server only; never paste it into chat or commit it |
| `OWNER_EMAIL`                   | The email you sign in with                                                                    |

Supabase setup, once:

1. Apply the migrations in `supabase/migrations` (schema, row-level security, the `fit-originals` storage bucket and the analysis functions).
2. Authentication, URL Configuration: set **Site URL** to the deployed address and add `<site>/auth/callback` to the redirect URLs.
3. Authentication, Sign In / Providers: Email on, Confirm email on.
4. **Straight after your first sign-in, turn off "Allow new users to sign up".** The anon key ships in the browser, so until sign-ups are closed anyone could create their own account. Row-level security would still keep them out of your data, but closing sign-ups keeps strangers out entirely.

A magic link must be opened in the same browser you asked for it in; opened elsewhere it shows "expired".

Check a watch file without importing it: `npx tsx scripts/inspect-fit.ts path/to/file.fit`, or see its coaching findings with `npx tsx scripts/analyse-fit.ts path/to/file.fit`. Both write nothing.

## Still to come

Dashboard and trends, an optional AI-written summary, privacy zones that hide the start and end of routes near home, and an installable phone app. Automatic Garmin sync and a race goal mode are ideas for later.
