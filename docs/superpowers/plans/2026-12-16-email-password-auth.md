# Email and password sign-in, open registration — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the owner-only magic link with email + password accounts that anyone can register (email confirmed once), plus database-backed rate limits on auth and the backend.

**Architecture:** Supabase Auth `signUp` / `signInWithPassword` / `resetPasswordForEmail`, with `enable_confirmations` on. Emails link to a new `/auth/confirm` route that calls `verifyOtp(token_hash)`, so links work on any device. The `OWNER_EMAIL` lock is removed everywhere; RLS (`user_id = auth.uid()`) already isolates users. Rate limits are counted in Postgres by a `security definer` function called with the service-role client.

**Tech Stack:** Next.js 15 App Router (server actions, route handlers, middleware), `@supabase/ssr`, Supabase Postgres + pgTAP, Vitest, Playwright (e2e + journeys), zod (`@/lib/zod`).

**Spec:** `docs/superpowers/specs/2026-12-16-email-password-auth-design.md`

## Global Constraints

- Password minimum length: 8, in zod and in `supabase/config.toml` (`minimum_password_length = 8`).
- `[auth.email] enable_confirmations = true`.
- Sign-in failure copy, same for unknown email and wrong password: `Email or password is wrong.`
- Unconfirmed copy: `Confirm your email first. Check your inbox for the link.` Button: `Resend confirmation email`, then `Sent. Check your email.`
- Other sign-in failure: `Could not sign in. Try again.`
- Bad/expired link (`/login?error=expired`): `That link has expired or was already used.`
- Forgot-password result, always: `If an account exists for that email, we sent a link.`
- Rate-limited copy (actions): `Too many attempts. Try again in a few minutes.` API: status `429`, body `{ "error": "Too many requests" }`, header `Retry-After` (seconds).
- Rate limits **fail open**: a counter error is logged and the request proceeds.
- No real email addresses anywhere in the repo (public). Tests use `@example.com` / `@test.local`.
- Web Worker fetches (unchanged here): `new URL(path, self.location.origin)`.
- Commits: `git commit -F <msgfile>`, no Claude attribution trailer. Ask the owner before any commit or push. Branch: `feature/email-password-auth`.
- When page text changes, update e2e tests that assert on it in the same task.
- While building, run only new and affected tests; full suites once at the end.

## Review Focus

1. **Signed-in user opens `/login` or `/register`** → sent to `/`, not shown a sign-in form. (Task 3 test)
2. **Reset link opened, then cookie expires or user just navigates to `/reset-password` while signed in normally** → sent to `/forgot-password`; password unchanged. (Task 6 test)
3. **Registering an email that already exists** (confirmed or not) → the same "Check your email" panel; no "already registered" text. (Task 5 test)
4. **Rate-limit DB call throws** (e.g. missing service key locally) → request still succeeds. (Task 2 test)
5. **Email with capitals or spaces** (` A@Example.COM`) → lowercased and trimmed before sign-up, sign-in, resend and reset, so the same account is found. (Task 5 test)

---

## File structure

| File                                                                                             | Responsibility                                                       |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| `supabase/migrations/20261216000001_accounts_and_rate_limits.sql`                                | profile trigger + backfill; `rate_limits` table; `hit_rate_limit` fn |
| `supabase/tests/accounts.test.sql`                                                               | pgTAP for trigger and `hit_rate_limit`                               |
| `supabase/templates/confirmation.html`, `recovery.html`                                          | token_hash email links                                               |
| `src/lib/rate-limit.ts`                                                                          | `LIMITS`, `rateLimit`, `clientIp`, `tooManyRequests`, `TOO_MANY`     |
| `src/lib/auth/require-user.ts`                                                                   | `getUserId`, `requireUser` (replaces `require-owner.ts`)             |
| `src/lib/auth/access.ts`                                                                         | `decideAccess` without the owner                                     |
| `src/lib/auth/schema.ts`                                                                         | `emailSchema`, `passwordSchema`, `newPasswordSchema`                 |
| `src/lib/auth/origin.ts`                                                                         | `originOf()` (moved from login actions)                              |
| `src/lib/auth/recovery-cookie.ts`                                                                | name and options of the recovery cookie                              |
| `src/app/auth/confirm/route.ts`                                                                  | verifyOtp landing (replaces `auth/callback`)                         |
| `src/app/login/*`, `src/app/register/*`, `src/app/forgot-password/*`, `src/app/reset-password/*` | page, form, actions each                                             |
| `src/components/auth/auth-card.tsx`                                                              | shared card shell (Stride wordmark + heading) used by the four pages |

Deleted: `src/lib/auth/owner.ts(+test)`, `src/lib/auth/require-owner.ts(+test)`, `src/app/auth/callback/*`.

---

### Task 1: Database — profile trigger and rate-limit counter

**Files:**

- Create: `supabase/migrations/20261216000001_accounts_and_rate_limits.sql`
- Create: `supabase/tests/accounts.test.sql`
- Modify: `supabase/tests/rls.test.sql:16` (the trigger now creates the profile: delete that insert)
- Modify: `src/lib/supabase/database.types.ts` (add `rate_limits` table and `hit_rate_limit` function types; regenerate with `supabase gen types typescript --local` if the CLI is available, else hand-edit to match)

**Interfaces:**

- Produces: SQL `public.hit_rate_limit(p_key text, p_limit int, p_window_seconds int) returns boolean`. Executable by `service_role` only.
- Fixed windows aligned to the epoch: `window_start = to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds)`. The app computes `Retry-After` the same way.

- [ ] **Step 1: Write the failing pgTAP test** `supabase/tests/accounts.test.sql` with `plan(6)`:
  - inserting into `auth.users` creates exactly one `public.profiles` row for that id;
  - `hit_rate_limit('t:x', 2, 60)` returns `true`, `true`, then `false`;
  - a different key `'t:y'` still returns `true`;
  - `has_function_privilege('authenticated', 'public.hit_rate_limit(text,int,int)', 'execute')` is false;
  - `rate_limits` has RLS enabled (`relrowsecurity`) and no policies.

- [ ] **Step 2: Run it, expect failure**

Run: `supabase test db`
Expected: FAIL in `accounts.test.sql` (function / trigger missing).

- [ ] **Step 3: Write the migration**
  - `public.handle_new_user()` `returns trigger language plpgsql security definer set search_path = ''`: `insert into public.profiles (user_id) values (new.id) on conflict (user_id) do nothing; return new;`. Trigger `on_auth_user_created after insert on auth.users for each row`.
  - Backfill: `insert into public.profiles (user_id) select id from auth.users on conflict do nothing;`
  - Table `public.rate_limits (key text not null, window_start timestamptz not null, count int not null default 0, primary key (key, window_start))`, `enable row level security`, no policies.
  - `hit_rate_limit`: `security definer set search_path = ''`; one `insert … on conflict (key, window_start) do update set count = rate_limits.count + 1 returning count`; when `random() < 0.01`, delete rows with `window_start < now() - interval '1 day'`; return `count <= p_limit`. `revoke execute … from public, anon, authenticated; grant execute … to service_role;`

- [ ] **Step 4: Remove the profile insert at `rls.test.sql:16`, run again**

Run: `supabase db reset; supabase test db`
Expected: all files PASS.

- [ ] **Step 5: Update `database.types.ts`; run** `npm run typecheck` → no errors.

- [ ] **Step 6: Commit** (after asking): migration, both test files, types.

---

### Task 2: Rate-limit helper

**Files:**

- Create: `src/lib/rate-limit.ts`, `src/lib/rate-limit.test.ts`

**Interfaces:**

- Consumes: `createSupabaseAdminClient()` from `@/lib/supabase/admin`; RPC `hit_rate_limit` (Task 1).
- Produces:
  - `type Bucket = "sign-in" | "register" | "email" | "import" | "analyse" | "write"`
  - `const LIMITS: Record<Bucket, { limit: number; windowSeconds: number }>` = sign-in 10/300, register 5/3600, email 3/3600, import 60/3600, analyse 30/3600, write 120/60.
  - `rateLimit(bucket: Bucket, subject: string): Promise<{ ok: true } | { ok: false; retryAfter: number }>`: key `${bucket}:${subject}`.
  - `clientIp(h: Headers): string`: first trimmed entry of `x-forwarded-for`, else `x-real-ip`, else `"unknown"`.
  - `tooManyRequests(retryAfter: number): Response`: 429, JSON `{ error: "Too many requests" }`, `Retry-After`.
  - `const TOO_MANY = "Too many attempts. Try again in a few minutes."`

- [ ] **Step 1: Write failing tests** (mock `@/lib/supabase/admin` with `rpc: vi.fn()`):
  - `rpc` resolves `{ data: true }` → `{ ok: true }`, called with `("hit_rate_limit", { p_key: "sign-in:1.2.3.4", p_limit: 10, p_window_seconds: 300 })`;
  - `{ data: false }` → `{ ok: false, retryAfter }` with `1 <= retryAfter <= 300` (use `vi.setSystemTime` to pin: at epoch second 1000 with a 300s window, `retryAfter === 200`);
  - `rpc` resolves `{ error: {...} }` → `{ ok: true }` and `console.error` called; `createSupabaseAdminClient` throwing → `{ ok: true }`;
  - `clientIp(new Headers({ "x-forwarded-for": " 9.9.9.9 , 10.0.0.1" }))` → `"9.9.9.9"`; only `x-real-ip: 8.8.8.8` → `"8.8.8.8"`; none → `"unknown"`;
  - `tooManyRequests(42)` → status 429, header `Retry-After: 42`, body `{ error: "Too many requests" }`.

- [ ] **Step 2:** `npx vitest run src/lib/rate-limit.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `src/lib/rate-limit.ts` (`import "server-only"`).
- [ ] **Step 4:** same command → PASS.
- [ ] **Step 5: Commit.**

---

### Task 3: Remove the owner lock (access, middleware, require-user)

**Files:**

- Create: `src/lib/auth/require-user.ts`, `src/lib/auth/require-user.test.ts`
- Modify: `src/lib/auth/access.ts`, `src/lib/auth/access.test.ts`, `src/lib/supabase/middleware.ts`, `src/lib/supabase/admin.ts` (doc comment: drop `OWNER_EMAIL`), `src/lib/analysis/after-save.ts` (+ its test), `src/lib/routes.ts`
- Delete: `src/lib/auth/owner.ts`, `owner.test.ts`, `require-owner.ts`, `require-owner.test.ts`
- Modify: `.env.example` (remove `OWNER_EMAIL=`)

**Interfaces:**

- Consumes: `rateLimit`, `tooManyRequests`, `Bucket` (Task 2).
- Produces:
  - `getUserId(): Promise<string | null>`: session user id via `supabase.auth.getUser()`.
  - `requireUser(bucket?: Bucket): Promise<UserCheck>`, where `type UserCheck = { ok: true; userId: string; supabase: ServerClient } | { ok: false; response: Response }`. Signed out → 401 `{ error: "Not signed in" }`. With `bucket`, calls `rateLimit(bucket, userId)` and returns `tooManyRequests(...)` when limited.
  - `decideAccess(input: { pathname: string; signedIn: boolean }): "allow" | "to-login" | "to-home"`.
    - `PUBLIC_PATHS`: existing install files, plus `/auth/confirm` (replacing `/auth/callback`).
    - `AUTH_PAGES = /login, /register, /forgot-password`: signed in → `"to-home"`, otherwise `"allow"`.
    - Every other path: signed out → `"to-login"`.
  - Middleware redirects `"to-home"` → `/`, `"to-login"` → `/login`; there is no deny branch and no sign-out.
  - `routes.ts`: add `/register`, `/forgot-password`, `/reset-password`.

- [ ] **Step 1: Write failing tests**
  - `access.test.ts`: `/login` signed out → allow; `/login`, `/register`, `/forgot-password` signed in → to-home; `/` signed out → to-login; `/` signed in → allow; `/auth/confirm` both → allow; `/reset-password` signed out → to-login, signed in → allow.
  - `require-user.test.ts`: no user → 401; user → `{ ok: true, userId }`; with `"import"` and `rateLimit` mocked to `{ ok: false, retryAfter: 30 }` → response status 429.
- [ ] **Step 2:** `npx vitest run src/lib/auth` → FAIL.
- [ ] **Step 3: Implement**, update middleware and `after-save.ts` (`getUserId`, rename `ownerId` → `userId`), delete the four owner files.
- [ ] **Step 4:** `npx vitest run src/lib/auth src/lib/analysis/after-save.test.ts` → PASS. `npm run typecheck` will still fail in API routes until Task 4. That is expected.
- [ ] **Step 5: Commit** together with Task 4 if typecheck must be green per commit (builder's call).

---

### Task 4: API routes and server actions — switch to requireUser and add rate limits

**Files:**

- Modify each route and its test:
  - `src/app/api/activities/upload-url/route.ts`: `requireUser("import")`
  - `src/app/api/activities/import/route.ts`: `requireUser("import")`
  - `src/app/api/import-jobs/route.ts` POST: `requireUser("import")`
  - `src/app/api/import-jobs/[id]/route.ts`: `requireUser()`, no limit (status read)
  - `src/app/api/activities/[id]/analyse/route.ts`: `requireUser("analyse")`
  - `src/app/api/analysis/recheck/route.ts`: `requireUser("analyse")`
- Modify server actions (and tests where they exist):
  - `import/actions.ts` `applyWatchProfile`: bucket `import`
  - All others use bucket `write`: `activities/new` `saveManualRun`; `activities/[id]/edit` `saveActivityEdit`; `activities/[id]/delete-action` `deleteActivity`; `body` `saveMeasurement`, `deleteMeasurement`, `saveBodyDetails`, `acceptRestingHr`; `settings` `saveProfile`; `settings/data-actions` `deleteEverything`; `settings/zone-actions` `addZone`, `deleteZone`.
- Create: `src/lib/rate-limit-action.ts`

**Interfaces:**

- Consumes: `requireUser`, `getUserId` (Task 3); `rateLimit`, `TOO_MANY` (Task 2).
- Produces: `limitAction(bucket: Bucket): Promise<string | null>`. Returns `TOO_MANY` when the signed-in user is over the limit, else `null` (also `null` when signed out; the action's own auth check handles that).

- [ ] **Step 1: Failing tests.** In each route test, replace the `OWNER_EMAIL` setup with a signed-in user mock and drop "non-owner → 403" cases. Add one test per limited route: `rateLimit` mocked limited → 429. Add `src/lib/rate-limit-action.test.ts`: limited → `TOO_MANY`; ok → `null`; signed out → `null`.
- [ ] **Step 2:** `npx vitest run src/app/api src/lib/rate-limit-action.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Each action calls `limitAction` first and, when it gets a message, returns its existing error shape carrying that message. Where the shape has no message field, add `message?: string` and show it in that form, next to its existing error text.
- [ ] **Step 4:** `npx vitest run src/app src/lib` → PASS; `npm run typecheck` → clean; `rg --count "OWNER_EMAIL|isOwnerEmail|requireOwner|getOwnerUserId" src` → no matches.
- [ ] **Step 5: Commit.**

---

### Task 5: Sign-in, register and resend (actions)

**Files:**

- Create: `src/lib/auth/schema.ts`, `src/lib/auth/origin.ts`
- Rewrite: `src/app/login/actions.ts`, `src/app/login/actions.test.ts`
- Create: `src/app/register/actions.ts`, `src/app/register/actions.test.ts`

**Interfaces:**

- Consumes: `rateLimit`, `clientIp`, `TOO_MANY` (Task 2).
- Produces:
  - `emailSchema`: trims, lowercases, validates email. `passwordSchema`: string, min 8, message `Use at least 8 characters.` `newPasswordSchema`: `{ password, confirm }`, refined so that `confirm` equal to `password` is required, with message `Passwords don't match.` on `confirm`.
  - `originOf(): Promise<string>`: moved unchanged from today's login actions.
  - `type SignInState = { status: "idle" | "error" | "unconfirmed"; message?: string; email?: string }`
  - `signIn(prev: SignInState, fd: FormData): Promise<SignInState>`. Fields: `email`, `password`. On success, `redirect("/")`. Supabase error `code === "email_not_confirmed"` → `{ status: "unconfirmed", email }`. `invalid_credentials` or validation failure → `Email or password is wrong.` Anything else → `Could not sign in. Try again.` Limited by `rateLimit("sign-in", ip)` → `TOO_MANY`.
  - `type ResendState = { status: "idle" | "sent" | "error"; message?: string }`
  - `resendConfirmation(prev: ResendState, fd: FormData): Promise<ResendState>`. Calls `auth.resend({ type: "signup", email, options: { emailRedirectTo: origin + "/auth/confirm" } })` and always returns `sent`, even on a Supabase error (no enumeration). Limited by both `email:<ip>` and `email:<address>`, using bucket `"email"` with subjects `ip` and `email`.
  - `type RegisterState = { status: "idle" | "sent" | "error"; email?: string; message?: string; fieldErrors?: { email?: string; password?: string; confirm?: string } }`
  - `register(prev: RegisterState, fd: FormData): Promise<RegisterState>`. Fields: `email`, `password`, `confirm`. Calls `auth.signUp({ email, password, options: { emailRedirectTo: origin + "/auth/confirm" } })`. Success, or a Supabase "already registered" error → `{ status: "sent", email }`. Other errors → `Could not create the account. Try again.` Limited by `rateLimit("register", ip)`.

- [ ] **Step 1: Failing tests** (mock `@/lib/supabase/server`, `next/headers` with `origin: https://stride.test` and `x-forwarded-for: 1.2.3.4`, `@/lib/rate-limit`'s `rateLimit`, and `next/navigation` `redirect`):
  - signIn: success → `redirect("/")` called with `{ email: "a@example.com", password }` from input `"  A@Example.COM "`; `invalid_credentials` → message `Email or password is wrong.`; `email_not_confirmed` → `{ status: "unconfirmed", email: "a@example.com" }`; network error → `Could not sign in. Try again.`; malformed email → the wrong-credentials message, and `signInWithPassword` is not called; limited → `TOO_MANY`, and the client is not called.
  - resend: returns `sent` when Supabase errors; limited on the address → `TOO_MANY`.
  - register: success → `sent` with `emailRedirectTo: "https://stride.test/auth/confirm"`; `password: "short"` → `fieldErrors.password`; mismatch → `fieldErrors.confirm === "Passwords don't match."`; Supabase `user_already_exists` → `sent`; limited → `TOO_MANY`.
- [ ] **Step 2:** `npx vitest run src/app/login/actions.test.ts src/app/register/actions.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** same → PASS.
- [ ] **Step 5: Commit.**

---

### Task 6: Confirm route, forgot and reset password, Supabase config

**Files:**

- Create: `src/app/auth/confirm/route.ts` (+ test). Delete: `src/app/auth/callback/route.ts` (+ test).
- Create: `src/lib/auth/recovery-cookie.ts`
- Create: `src/app/forgot-password/actions.ts` (+ test), `src/app/reset-password/actions.ts` (+ test)
- Create: `supabase/templates/confirmation.html`, `supabase/templates/recovery.html`
- Modify: `supabase/config.toml`:
  - `enable_confirmations = true`
  - `minimum_password_length = 8`
  - `additional_redirect_urls` gains `http://localhost:3000/auth/confirm` and `http://127.0.0.1:3000/auth/confirm`, and loses `/auth/callback`
  - `[auth.email.template.confirmation]` and `[auth.email.template.recovery]` with `subject` and `content_path`

**Interfaces:**

- Consumes: `originOf`, `emailSchema`, `newPasswordSchema` (Task 5); `rateLimit`, `clientIp`, `TOO_MANY` (Task 2).
- Produces:
  - Email templates link to `{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email` (confirmation) and `…&type=recovery` (recovery). `RedirectTo` is the `emailRedirectTo`/`redirectTo` the actions pass (`<origin>/auth/confirm`), so the session cookie lands on the host the user started from.
  - `RECOVERY_COOKIE = "stride-recovery"` and `recoveryCookieOptions`: `{ httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 900 }`.
  - `GET /auth/confirm?token_hash&type`: `type` must be `email` or `recovery`, otherwise → `/login?error=expired`. Calls `auth.verifyOtp({ type, token_hash })`; an error → `/login?error=expired`. Type `email` → `/`. Type `recovery` → sets the recovery cookie and redirects to `/reset-password`. No `next` parameter (nothing to open-redirect).
  - `requestPasswordReset(prev: ForgotState, fd): Promise<ForgotState>`, where `type ForgotState = { status: "idle" | "sent" | "error"; message?: string }`. Calls `auth.resetPasswordForEmail(email, { redirectTo: origin + "/auth/confirm" })`. Always returns `sent` unless limited (same two `email` buckets as resend).
  - `updatePassword(prev: ResetState, fd): Promise<ResetState>`, where `type ResetState = { status: "idle" | "error"; message?: string; fieldErrors?: { password?: string; confirm?: string } }`. No recovery cookie or no session → `redirect("/forgot-password")`. Valid → `auth.updateUser({ password })`, deletes the cookie, `redirect("/")`. Supabase error → `Could not save the password. Try again.` Limited by `rateLimit("write", userId)`.
  - The `/reset-password` page itself also redirects to `/forgot-password` when the cookie is missing.

- [ ] **Step 1: Failing tests:**
  - confirm route: missing `token_hash` → `/login?error=expired`; `type=magiclink` → expired; `verifyOtp` error → expired; `type=email` ok → `/`; `type=recovery` ok → `/reset-password`, and the response sets `stride-recovery` with `HttpOnly` and `Max-Age=900`.
  - forgot: Supabase error still → `sent`; called with `redirectTo: "https://stride.test/auth/confirm"`; limited → `TOO_MANY`.
  - reset: no cookie → `redirect("/forgot-password")`, and `updateUser` is not called; cookie + mismatch → `fieldErrors.confirm`; cookie + valid → `updateUser({ password })`, cookie deleted, `redirect("/")`.
- [ ] **Step 2:** `npx vitest run src/app/auth src/app/forgot-password src/app/reset-password` → FAIL.
- [ ] **Step 3: Implement**, plus the templates and the config changes.
- [ ] **Step 4:** same → PASS. Then `supabase stop; supabase start` → starts with no config error.
- [ ] **Step 5: Commit.**

---

### Task 7: Pages and forms

Use the frontend-design skill (owner's rule for UI work). Keep today's login card look.

**Files:**

- Create: `src/components/auth/auth-card.tsx`: `AuthCard({ title, children })` (wordmark + `h1`, lifted from today's `login/page.tsx`)
- Rewrite: `src/app/login/page.tsx`, `login-form.tsx`, `login-form.test.tsx`
- Create: `src/app/register/page.tsx`, `register-form.tsx`, `register-form.test.tsx`
- Create: `src/app/forgot-password/page.tsx`, `forgot-form.tsx`, `forgot-form.test.tsx`
- Create: `src/app/reset-password/page.tsx`, `reset-form.tsx`, `reset-form.test.tsx`
- Modify: `e2e/auth.spec.ts`

**Interfaces:**

- Consumes: the actions and state types from Tasks 5 and 6.
- Page titles (`metadata.title` and `h1`): `Sign in`, `Create an account`, `Reset your password`, `Set a new password`.
- Labels and buttons:
  - Login: `Email`, `Password`; button `Sign in`; links `Forgot password?` → `/forgot-password` and `Create an account` → `/register`.
  - Register: `Email`, `Password`, `Confirm password`; button `Create account`; link `Already have an account? Sign in`.
  - Forgot: `Email`; button `Send reset link`.
  - Reset: `New password`, `Confirm password`; button `Save password`.
- Sent panels use heading `Check your email`. Register: `We sent a confirmation link to <email>.` Forgot: the global copy.
- Login in `unconfirmed` state shows the unconfirmed copy and a `Resend confirmation email` form (hidden email field) bound to `resendConfirmation`. Sent → `Sent. Check your email.`
- `autoComplete`: `email`, `current-password` (login), `new-password` (register/reset). `ClearSavedPages` stays on the login page.

- [ ] **Step 1: Failing component tests**, mirroring today's `login-form.test.tsx` style: each form renders its labels and button; each state's message shows; the login unconfirmed state shows the resend button; field errors render next to their field with `aria-describedby`.
- [ ] **Step 2:** `npx vitest run src/app/login src/app/register src/app/forgot-password src/app/reset-password` → FAIL.
- [ ] **Step 3: Implement the pages and forms.**
- [ ] **Step 4:** the same tests → PASS.
- [ ] **Step 5: Update `e2e/auth.spec.ts`:**
  - signed-out redirect loop over `routes`, skipping `/login`, `/register` and `/forgot-password`, and expecting `/reset-password` → `/login`;
  - login shows `Email`, `Password` and an enabled `Sign in`;
  - wrong password → `Email or password is wrong.`;
  - `/auth/confirm` with no params → `/login?error=expired` and the expired copy;
  - `/register` shows its three fields.

  Run: `npm run test:e2e -- e2e/auth.spec.ts` → PASS.

- [ ] **Step 6:** check in Firefox (owner's browser) that the four pages look right on desktop and at 375px width. Take screenshots for the owner.
- [ ] **Step 7: Commit.**

---

### Task 8: Journeys, docs and full verification

**Files:**

- Modify: `journeys/journeys.spec.ts`. Replace `resetOwner`, `latestSignInLink` and `signIn` with:
  - `resetUser()`: deletes the journey user and the mailbox; unchanged apart from the name.
  - `latestEmailLink(path: "/auth/confirm")`: finds the newest Mailpit message to the journey user, extracts the first `http…/auth/confirm?token_hash=…` link, and unescapes `&amp;`.
  - `register()`: on `/register`, fills the fields with password `JOURNEY_PASSWORD` (a new env var with a test value, added to the workflow and `.env.example`), sees `Check your email`, then opens the link and lands on `/`.
  - `signIn()`: on `/login`, fills email and password, then `Sign in` → `/`.

  Rename J1 to `J1 first-time setup: create an account, confirm my email and set up my details`. It uses `register()`. Other journeys call `signIn()` where they used to.

  Add `J0 forgot my password`: sign out → `/forgot-password` → open the email link → `/reset-password` → set a new password → `/` → sign out → sign in with the new password.

- Modify: `.github/workflows/*.yml`: rename `JOURNEY_OWNER` → `JOURNEY_EMAIL` and add `JOURNEY_PASSWORD`. Both are test values, not secrets.
- Modify: `README.md`:
  - Drop "sign-in is locked to my account".
  - Replace the auth setup steps with:
    1. In Supabase Authentication, turn on Confirm email and set the minimum password length to 8.
    2. Paste both templates from `supabase/templates/`.
    3. Add `<site>/auth/confirm` to the redirect URLs.
    4. Set up custom SMTP (the built-in mailer allows only a few emails per hour).
    5. Remove `OWNER_EMAIL` from Vercel.
    6. Existing magic-link account: use Forgot password to set a password.
- Modify: `docs/01-product-requirements.md`: F1 becomes "Accounts: email and password, email confirmed at registration"; update the "single-user" decision and the out-of-scope line. `docs/02-technical-requirements.md`: the auth section, and the rate limits table (copy from the spec).

- [ ] **Step 1: Update the journeys, workflow and docs.**
- [ ] **Step 2:** `supabase db reset; npm run test:journeys` → all journeys PASS.
- [ ] **Step 3: Full verification before asking to push.** Run each and show its output:
  - `npm run format:check`
  - `npm run lint`
  - `npm run typecheck`
  - `npm test`
  - `supabase test db`
  - `npm run test:e2e`
  - `npm run build`
- [ ] **Step 4:** `rg --count "OWNER_EMAIL|JOURNEY_OWNER|Send sign-in link|auth/callback" .`, excluding `node_modules`, `docs/superpowers` and the old plans → no matches outside history docs.
- [ ] **Step 5: Run `/code-review`** (owner's rule) and fix what it finds.
- [ ] **Step 6: Commit.** Ask before pushing and opening the PR.
