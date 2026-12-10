# Phase 1: Data Foundation and Sign-in Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only the owner can sign in by magic link; the database from file 05 exists with RLS; `/settings` saves profile, units, time zone, theme and shows the heart-rate zone table.

**Architecture:** Supabase Auth (PKCE magic link) with `@supabase/ssr` cookies. A Next.js middleware makes one access decision per request (`allow` / `to-login` / `deny`) from the session email and `OWNER_EMAIL`, failing closed. Heart-rate zone and profile rules are pure functions in `src/lib`, unit-tested; pages and server actions are thin wrappers around them. Migrations are file 05's SQL verbatim, applied to `stride-prod` and committed under `supabase/migrations`.

**Tech Stack:** Next.js 15.5.29 App Router, React 19.1, TypeScript, Tailwind 4, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), Zod, Vitest, Playwright, pgTAP via `supabase test db`.

**Spec:** `docs/05-backend-schema.md` (sections 2-4), `docs/01-product-requirements.md` (F1, F2), `docs/03-app-flow.md` (/login, /settings), `docs/02-technical-requirements.md` (section 5), `docs/06-implementation-plan.md` (Phase 1), `docs/04-design-brief.md` (zone colours, forms, login).

## Global Constraints

- Migration SQL is file 05 section 4 exactly (tables, enums, indexes, policies, `fit-originals` bucket). Only additive follow-up migrations are allowed.
- `SUPABASE_SERVICE_ROLE_KEY` and `OWNER_EMAIL` are server-only, never prefixed `NEXT_PUBLIC_`. Never print or commit keys.
- Auth check uses `supabase.auth.getUser()`, never `getSession()`, in middleware and server code.
- Owner lock fails closed: if `OWNER_EMAIL` is unset or empty, nobody is allowed.
- Exact copy: "Send sign-in link"; "Check your email"; "use a different email"; error "We could not send a link to that address"; expired link message plus resend; zones labelled "Z1" to "Z5" with bpm ranges; max HR label "estimated" when blank.
- Estimated max HR = 208 - 0.7 x age, age = current year minus `birth_year`, rounded to a whole bpm.
- Defaults: units `metric`, timezone `Africa/Johannesburg`, zone method `watch` ("Match my watch"), theme `system`.
- Field limits mirror the DB checks: birth_year 1920-2020, max_hr 120-230, resting_hr 30-100.
- All server actions and API routes validate input with Zod.
- Zone colours come from `src/lib/tokens.ts` (file 04: Z1 #9AA5B1, Z2 #3C8DBC, Z3 #3E9B6B, Z4 #E0A21B, Z5 #C8442E); every zone is also identified by text, never colour alone.
- Save is the single primary button on forms; Settings uses the same input and button styles as the rest of the app.
- Conventional commits. `npm run lint`, `typecheck`, `format:check`, `test`, `build` must pass.
- Execution environment: the device shell cannot finish `npm install` or `next build`. Work in a cloud workspace copy (tar the repo without `node_modules` and `.git`, stage it, `npm ci` there), run all npm commands there, and copy changed files back to the Stride folder before committing. Database steps use the Supabase connector against project `lvbbdyqwgqftadeemgoc` (`stride-prod`). Pushing needs the owner's terminal.
- Not in Phase 1: observed max HR, the "from watch" profile card, background re-analysis, AI toggle, privacy zones, export and delete-everything (later phases).

## Review Focus

- Owner email typed with different case or stray spaces (`" Owner@Example.com "`) must still sign in; a different address gets the same neutral error as any failure.
- `OWNER_EMAIL` missing in the environment: every route redirects to `/login` and no link is sent (fail closed, no crash).
- Birth year and max HR both blank, or reserve method chosen with resting HR blank: Settings shows a prompt instead of zones, never `NaN` or an exception.
- Expired or reused magic link (callback with a bad or missing `code`): lands on `/login` with the expired message and resend, not a 500.
- Stored `hr_zone_bounds` that is the wrong length or not ascending: ignore it and fall back to percent-of-max zones.
- Resting HR greater than or equal to max HR is rejected with a field error.

---

### Task 1: Database schema, RLS and generated types

**Files:**

- Create: `supabase/migrations/20261107000001_schema.sql`, `20261107000002_rls.sql`, `20261107000003_storage.sql`, `20261107000004_hardening.sql`
- Create: `supabase/tests/rls.test.sql`
- Create: `src/lib/supabase/database.types.ts`
- Modify: `.github/workflows/ci.yml` (add `db` job)

**Interfaces:**

- Produces: `Database` type exported from `src/lib/supabase/database.types.ts`; `Tables<"profiles">` row shape used by Tasks 2, 4, 5.

- [ ] **Step 1: Write `supabase/tests/rls.test.sql` (pgTAP)** creating two auth users A and B, one profile, activity, import_job, body_measurement and privacy_zone for A. Assertions: as B, `select count(*)` is 0 on each of those five tables; as B, inserting a profile with `user_id` = A fails with SQLSTATE 42501; as `anon`, selecting from `profiles` and `activities` returns 0 rows or is denied; as B, selecting A's `storage.objects` row in `fit-originals` returns 0 rows; as A, all five counts are 1.
- [ ] **Step 2: Run it on prod inside a rolled-back transaction** (Supabase `execute_sql`, test wrapped in a `DO` block that raises at the end so nothing persists). Expected: fails because tables do not exist.
- [ ] **Step 3: Split file 05 section 4 into the first three migration files verbatim** (schema + enums + view; RLS enable + policies; storage bucket + policies). Do not edit the SQL.
- [ ] **Step 4: Apply the three migrations with `apply_migration` to `stride-prod`**, then `list_tables` shows all 12 tables with `rls_enabled = true`.
- [ ] **Step 5: Re-run the Step 2 check.** Expected: all assertions pass; `select count(*) from auth.users` unchanged (nothing leaked).
- [ ] **Step 6: Run `get_advisors` (security).** Put fixes in `20261107000004_hardening.sql` (at least `set search_path = ''` on `set_updated_at`); apply it; re-run advisors. Record any warning you deliberately leave in the commit message.
- [ ] **Step 7: Generate types** with `generate_typescript_types` into `src/lib/supabase/database.types.ts`; `npm run typecheck` passes.
- [ ] **Step 8: Add CI job `db`**: `supabase/setup-cli@v1`, `supabase start`, `supabase test db`.
- [ ] **Step 9: Commit** `feat(db): schema, RLS, storage bucket and types from file 05`.

### Task 2: Heart-rate zones and profile validation (pure logic)

**Files:**

- Create: `src/lib/hr-zones.ts`, `src/lib/hr-zones.test.ts`, `src/lib/profile.ts`, `src/lib/profile.test.ts`
- Modify: `package.json` (add `zod`)

**Interfaces:**

- Produces in `hr-zones.ts`:
  - `type ZoneMethod = "watch" | "reserve"`
  - `type Zone = { zone: 1|2|3|4|5; label: "Z1"|"Z2"|"Z3"|"Z4"|"Z5"; minBpm: number; maxBpm: number }`
  - `estimateMaxHr(birthYear: number, now?: Date): number`
  - `computeZones(input: { method: ZoneMethod; maxHr: number; restingHr?: number | null; watchBounds?: number[] | null }): Zone[] | null`
- Produces in `profile.ts`:
  - `profileInputSchema` (Zod) and `type ProfileInput`
  - `resolveMaxHr(p: { max_hr: number | null; birth_year: number | null }, now?: Date): { value: number | null; source: "manual" | "estimated" }`

- [ ] **Step 1: Write failing tests in `hr-zones.test.ts`:**
  - `estimateMaxHr(1990, new Date("2026-06-01"))` equals 183 (age 36: 208 - 25.2 = 182.8).
  - Watch method, `maxHr: 207`, no bounds: edges 104/124/145/166/186/207, so Z1 104-123, Z2 124-144, Z3 145-165, Z4 166-185, Z5 186-207 (each zone's max is next edge minus 1; Z5 ends at the top edge).
  - Watch method with `watchBounds: [104,124,145,166,186,207]` gives the same zones; with `[100,120,140,160,180,200]` gives Z1 100-119 ... Z5 180-200.
  - Reserve method, `maxHr: 190, restingHr: 50`: Z1 120-133, Z2 134-147, Z3 148-161, Z4 162-175, Z5 176-190.
  - Reserve with `restingHr` null returns `null`.
  - Bounds of length 5, or `[104,124,124,166,186,207]`, are ignored (falls back to percent-of-max).
- [ ] **Step 2: Run `npx vitest run src/lib/hr-zones.test.ts`.** Expected: FAIL, module not found.
- [ ] **Step 3: Implement `hr-zones.ts`.** Edges = `Math.round(max * p)` for p in 0.5..1.0 step 0.1 (watch) or `Math.round(rest + p * (max - rest))` (reserve); valid watch bounds override the edges.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Write failing tests in `profile.test.ts`:** schema accepts a full valid profile; rejects birth_year 1919 and 2021, max_hr 119 and 231, resting_hr 29 and 101, `resting_hr >= max_hr` (error on `resting_hr`), timezone `"Mars/Base"`, units `"stones"`; accepts blank optional fields as `null`; `resolveMaxHr({max_hr: 190, birth_year: 1990})` is `{value: 190, source: "manual"}`; `resolveMaxHr({max_hr: null, birth_year: 1990}, new Date("2026-06-01"))` is `{value: 183, source: "estimated"}`; both null returns `{value: null, source: "estimated"}`.
- [ ] **Step 6: Implement `profile.ts`.** Timezone validated by constructing `Intl.DateTimeFormat(undefined, { timeZone })` in a Zod refinement.
- [ ] **Step 7: Run `npm test`, `typecheck`, `lint`.** Expected: all pass.
- [ ] **Step 8: Commit** `feat(profile): heart-rate zone and profile validation logic`.

### Task 3: Owner lock (access decision, Supabase clients, middleware)

**Files:**

- Create: `src/lib/auth/owner.ts`, `src/lib/auth/owner.test.ts`, `src/lib/auth/access.ts`, `src/lib/auth/access.test.ts`
- Create: `src/lib/supabase/server.ts`, `client.ts`, `middleware.ts`; `src/middleware.ts`
- Create: `e2e/auth.spec.ts`; Modify: `e2e/shell.spec.ts`, `playwright.config.ts`
- Modify: `package.json` (add `@supabase/ssr`, `@supabase/supabase-js`)

**Interfaces:**

- Produces: `isOwnerEmail(email: string | null | undefined, ownerEmail: string | undefined): boolean`
- Produces: `decideAccess(i: { pathname: string; email: string | null; ownerEmail: string | undefined }): "allow" | "to-login" | "deny"`
- Produces: `createSupabaseServerClient(): Promise<SupabaseClient<Database>>` (server components, actions, route handlers) and `createSupabaseBrowserClient()`
- Produces: `updateSession(request: NextRequest): Promise<NextResponse>` used only by `src/middleware.ts`

- [ ] **Step 1: Write failing tests.** `isOwnerEmail`: true for exact and for different case and surrounding spaces; false for another address, for null, and for any email when `ownerEmail` is `undefined` or `""`. `decideAccess`: `/login` and `/auth/callback` are `allow` for anyone; any other path with `email: null` is `to-login`; with a non-owner email is `deny`; with the owner email is `allow`; with `ownerEmail: undefined` every non-public path is `to-login` or `deny`, never `allow`.
- [ ] **Step 2: Run `npx vitest run src/lib/auth`.** Expected: FAIL.
- [ ] **Step 3: Implement `owner.ts` and `access.ts`** (pure, no I/O).
- [ ] **Step 4: Implement the three Supabase client modules and `middleware.ts`** following the `@supabase/ssr` cookie pattern; `updateSession` calls `getUser()`, applies `decideAccess`, redirects `to-login` to `/login`, and on `deny` signs out and redirects to `/login?error=not-allowed`. Matcher excludes `_next/static`, `_next/image`, `favicon.ico` and font and image files.
- [ ] **Step 5: Change `playwright.config.ts`** `webServer.env` to supply `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, a dummy anon key and `OWNER_EMAIL=owner@example.com` (no network is needed without a session cookie).
- [ ] **Step 6: Write `e2e/auth.spec.ts`:** for each path in `src/lib/routes.ts`, visiting it ends on `/login`; `/login` renders the email field and "Send sign-in link". Rework `e2e/shell.spec.ts` so it no longer assumes unauthenticated access to app pages (the shell stays covered by `shell.test.tsx`).
- [ ] **Step 7: Run `npm run test:e2e` and `npm test`.** Expected: PASS.
- [ ] **Step 8: Commit** `feat(auth): owner lock middleware and Supabase clients`.

### Task 4: Magic-link sign-in flow (/login, callback, sign out)

**Files:**

- Modify: `src/app/login/page.tsx`
- Create: `src/app/login/actions.ts`, `src/app/login/login-form.tsx`, `src/app/login/login-form.test.tsx`
- Create: `src/app/auth/callback/route.ts`, `src/app/auth/signout/route.ts`

**Interfaces:**

- Consumes: `isOwnerEmail`, `createSupabaseServerClient`
- Produces: `sendSignInLink(prev: SignInState, formData: FormData): Promise<SignInState>` where `type SignInState = { status: "idle" | "sent" | "error"; email?: string }`

- [ ] **Step 1: Write failing component tests** for `LoginForm`: idle shows the email field and "Send sign-in link"; submitting shows a disabled button while sending; `sent` shows "Check your email" and a "use a different email" control that returns to idle; `error` shows "We could not send a link to that address"; `?error=expired` shows the expired message with a resend form; `?error=not-allowed` shows the neutral error text.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `sendSignInLink`.** Zod-validate the email; if `!isOwnerEmail(email, process.env.OWNER_EMAIL)` return `{status: "error"}` without calling Supabase; otherwise `signInWithOtp({ email, options: { emailRedirectTo: <origin>/auth/callback, shouldCreateUser: true } })`; any Supabase error also returns `{status: "error"}`.
- [ ] **Step 4: Implement `LoginForm` and the centred-card login page** (logo above, nothing else, per file 04).
- [ ] **Step 5: Implement `GET /auth/callback`.** Exchange `code` for a session; on missing or failed exchange redirect to `/login?error=expired`; if the session email is not the owner, sign out and redirect to `/login?error=not-allowed`; otherwise upsert `profiles` `{ user_id }` with ignore-duplicates through the user's own client, then redirect to `/`.
- [ ] **Step 6: Implement `POST /auth/signout`** (sign out, redirect to `/login`).
- [ ] **Step 7: Add route-handler tests** with a mocked Supabase client: callback without `code` redirects to `/login?error=expired`; non-owner session is signed out and redirected to `not-allowed`; owner session upserts the profile and redirects to `/`.
- [ ] **Step 8: Run `npm test`, `lint`, `typecheck`, `npm run test:e2e`.** Expected: all pass.
- [ ] **Step 9: Commit** `feat(auth): magic-link login, callback and sign out`.

### Task 5: Settings profile, units, time zone, theme and zone table

**Files:**

- Modify: `src/app/(app)/settings/page.tsx`
- Create: `src/app/(app)/settings/actions.ts`, `settings-form.tsx`, `settings-form.test.tsx`, `src/components/zone-table.tsx`, `zone-table.test.tsx`

**Interfaces:**

- Consumes: `computeZones`, `resolveMaxHr`, `profileInputSchema`, `Tables<"profiles">`
- Produces: `saveProfile(prev: SaveState, formData: FormData): Promise<SaveState>` where `type SaveState = { status: "idle" | "saved" | "error"; fieldErrors?: Record<string, string> }`; `ZoneTable({ zones: Zone[] | null; reason?: string })`

- [ ] **Step 1: Write failing tests.** `ZoneTable` with the 207-max example renders five rows labelled Z1 to Z5 with "104-123 bpm" through "186-207 bpm"; with `zones: null` renders the supplied prompt text. `SettingsForm`: blank max HR with birth year 1990 shows "183" and the word "estimated"; typing a max HR changes the label to manual and the zone table updates; choosing Heart-rate reserve with resting HR blank shows "Enter resting heart rate to use heart-rate reserve"; both blank shows a prompt to enter birth year or max HR; Save is the only primary button.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement `ZoneTable`** using zone colours from `tokens.ts` plus the text label.
- [ ] **Step 4: Implement `SettingsForm`** (display name, birth year, max HR, resting HR, zone method select with "Match my watch" default and "Heart-rate reserve", units, time zone select from `Intl.supportedValuesOf("timeZone")`, theme System/Light/Dark wired to `next-themes`, sign-out button posting to `/auth/signout`).
- [ ] **Step 5: Implement `saveProfile`.** Zod-validate; set `hr_source` to `manual` when `max_hr` is given, else `estimated`; update the signed-in user's own row (`user_id = auth.uid()`); return field errors for invalid input. Page loads the row server-side and passes it to the form.
- [ ] **Step 6: Test `saveProfile`** with a mocked Supabase client: valid input updates the row with the expected columns; resting 150 with max 140 returns `fieldErrors.resting_hr` and performs no update.
- [ ] **Step 7: Run `npm test`, `lint`, `typecheck`, `format:check`, `build`.** Expected: all pass.
- [ ] **Step 8: Commit** `feat(settings): profile, units, time zone, theme and heart-rate zones`.

### Task 6: Docs, deploy and acceptance

**Files:**

- Modify: `README.md` (Supabase setup, env vars, how to disable public sign-ups)

- [ ] **Step 1: Update README** with the sign-in flow, required env vars, and the post-first-sign-in step: Supabase dashboard, Authentication, Sign In / Providers, turn off "Allow new users to sign up".
- [ ] **Step 2: Push, wait for CI** (`checks`, `e2e`, `db` all green) and the Vercel deployment.
- [ ] **Step 3: Check the deployed site:** `/`, `/settings` and `/import` redirect to `/login` when signed out; a non-owner address shows the neutral error.
- [ ] **Step 4: Owner acceptance on the live URL:** sign in with the owner email via the emailed link; set birth year, max HR blank; confirm "estimated" and the zone table; save, reload and confirm values persist; switch theme and reload.
- [ ] **Step 5: Owner turns off public sign-ups in Supabase**; confirm a second email still cannot sign in.
- [ ] **Step 6: Sessions (F1: 30 days on a device).** Supabase refresh tokens persist until sign-out by default, so the owner stays signed in at least 30 days. Time-boxing sessions is a paid-plan setting; record this in the README rather than building around it.
- [ ] **Step 7: Commit** `docs: Phase 1 setup notes`.
