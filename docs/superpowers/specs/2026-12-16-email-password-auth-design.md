# Email and password sign-in, open registration — design

Date: 2026-12-16. Status: approved in conversation (owner: "anyone can register, sounds right, run with it").

## Intent

Replace the magic-link, single-owner sign-in with ordinary accounts:

- Anyone can create an account with email and password.
- Registration confirms the email once, by an emailed link.
- After that, signing in is email + password only. No email is sent on sign-in.

This turns Stride from a single-owner app into a multi-user app. Data isolation already exists:
every table's RLS policy is `user_id = auth.uid()`, and every service-role query filters by the
verified user id. So the work is the sign-in screens plus removing the `OWNER_EMAIL` lock.

## Goals

- `/login`: email + password sign-in.
- `/register`: email + password + confirm password; confirmation email; account usable only after
  confirming.
- Forgot password: email link → set a new password.
- Resend the confirmation email from the sign-in page when sign-in fails for an unconfirmed account.
- Any confirmed user can use every feature, on their own data only.

## Non-goals

- Social / OAuth sign-in, passkeys, 2FA.
- Delete-account (Settings' "delete everything" keeps the sign-in, unchanged).
- Changing email or password from Settings.
- Sharing data between users, admin roles.

## Anti-goals (failure even if it "works")

- One user can see or change another user's data (any route, action, storage path, or export).
- Sign-in error messages that reveal whether an email is registered (sign-in says the same thing
  for unknown email and wrong password; forgot-password always says "if an account exists, we sent a link").
- A user signing in before confirming their email.

## Constraints

- Supabase Auth (`@supabase/ssr`), Next.js App Router, server actions; existing look of the login card.
- `supabase/config.toml`: `[auth.email] enable_confirmations = true`. The hosted project must have
  "Confirm email" on as well (dashboard; owner does this, noted in README).
- Hosted Supabase's built-in mailer is heavily rate-limited (a few emails per hour). Real open sign-up
  needs custom SMTP on the hosted project. Out of scope for code; documented in README as a launch step.
- Minimum password length 8, enforced in the app (zod) and in config (`minimum_password_length = 8`).
- The repo is public: no real emails in tests, fixtures or docs.
- Future AI summaries (`ANTHROPIC_API_KEY`, not yet called anywhere) will be paid by the owner for
  every user. Whoever builds that feature must add a limit. Not part of this change.

## Approaches considered

1. **Supabase email+password with built-in confirmation (chosen).** `signUp` sends the confirmation;
   with `enable_confirmations` on, `signInWithPassword` refuses unconfirmed users (`email_not_confirmed`).
   Least code, Supabase owns hashing, rate limits and tokens.
2. Keep magic link for sign-in, add password as an option. Rejected: the owner asked for
   verification only at registration, not on every sign-in.
3. Own confirmation table and tokens. Rejected: re-implements what Supabase already does, more to secure.

## The design

### Pages and routes

| Path               | Public                                       | What it does                                                                                                                                                       |
| ------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/login`           | yes                                          | Email, password, "Sign in". Links: "Forgot password?", "Create an account". Shows `?error=` / `?notice=` messages.                                                 |
| `/register`        | yes                                          | Email, password, confirm password, "Create account". On success: "Check your email" panel naming the address.                                                      |
| `/forgot-password` | yes                                          | Email, "Send reset link". Always shows the same "If an account exists for that email, we sent a link" panel.                                                       |
| `/reset-password`  | signed-in only (session from the reset link) | New password + confirm, "Save password" → dashboard.                                                                                                               |
| `/auth/callback`   | yes                                          | Exchanges `code` for a session (confirmation and reset links). Upserts the profile row. Redirects to `next` (only same-site paths starting with `/`; default `/`). |
| `/auth/signout`    | —                                            | Unchanged.                                                                                                                                                         |

### Sign-in messages

- Wrong email or password (also unknown email): "Email or password is wrong."
- `email_not_confirmed`: "Confirm your email first. Check your inbox for the link." plus a
  "Resend confirmation email" button (`auth.resend({ type: "signup" })`), then "Sent. Check your email."
- Anything else (network, rate limit): "Could not sign in. Try again."
- `?error=expired` (bad/old link at callback): "That link has expired or was already used."
- `?notice=password-updated`: not needed. Reset goes straight to the dashboard.

### Register rules

- Email valid (zod), lowercased and trimmed; password ≥ 8; both password fields match (checked
  server-side, field errors shown next to the fields).
- `signUp({ email, password, options: { emailRedirectTo: <origin>/auth/callback } })`.
- Already-registered email: Supabase returns a fake success for confirmed users. Show the same
  "Check your email" panel either way. This does not reveal who has an account.

### Removing the owner lock

- Delete `src/lib/auth/owner.ts` and its test.
- `access.ts`: `decideAccess({ pathname, signedIn })` → `"allow" | "to-login"`. Public paths gain
  `/register`, `/forgot-password`. Signed-in users visiting `/login` or `/register` go to `/`
  (builder's call whether in middleware or the page).
- `require-owner.ts` → `require-user.ts`: `getUserId()` and `requireUser()` (401 when signed out;
  no 403 case). Update every caller (API routes under `src/app/api/**`, `after-save.ts`, server actions).
- Middleware: no `OWNER_EMAIL`, no "deny" branch.
- `admin.ts` comment: "caller has checked the session" (drop `OWNER_EMAIL`).
- `.env.example`, README, `docs/01-product-requirements.md` F1 and the "single-user" decision,
  `docs/02-technical-requirements.md`: update to multi-user email+password.

### Tests

- Unit tests for each new server action (sign in, register, resend, forgot, reset) with the Supabase
  client mocked, including each message above.
- Form component tests for login and register (mirror `login-form.test.tsx`).
- `access.test.ts`, `require-user.test.ts`, callback route test (incl. `next` open-redirect guard).
- RLS test: a second user cannot read the first user's rows (add to `supabase/tests/rls.test.sql`
  if not already covered).
- Journeys (`journeys/journeys.spec.ts`): replace the magic-link `signIn()` with register → open the
  confirmation link from Mailpit → sign out → sign in with password. Add a journey for wrong password and
  for forgot password. Update every assertion on the old page text ("Send sign-in link", "Check your email").

## Rate limits (owner decision: no quotas, but rate-limit the backend)

### Approaches considered

1. **Postgres counter in Supabase (chosen by the owner).** No new service, works on serverless, testable
   with pgTAP. Cost: one extra DB round trip per request.
2. Upstash Redis + `@upstash/ratelimit`. Faster, but a new account, service and secrets. Rejected.
3. Vercel Firewall rules. IP-only (not per user), live outside the repo, can't be tested, and very limited on the
   Hobby plan. Rejected.

### Design

- Migration: table `rate_limits (key text, window_start timestamptz, count int, primary key (key, window_start))`,
  RLS enabled with no policies (no browser access). `security definer` function
  `hit_rate_limit(p_key text, p_limit int, p_window_seconds int) returns boolean` does one atomic
  `insert … on conflict do update set count = count + 1` for the current fixed window and returns
  `count <= p_limit`. Execute granted to `service_role` only. Old windows are deleted opportunistically
  (e.g. rows older than a day, inside the same function, on a small fraction of calls). The builder may pick
  another cleanup method.
- App helper `src/lib/rate-limit.ts`: `rateLimit(bucket, subject)` using the admin client, with the limits
  table below in one place. **Fails open** when the DB call errors (logged), so a counter problem never
  locks users out. Real attackers still hit Supabase's own auth limits.
- Why the app limits auth per IP: auth calls run server-side on Vercel, so Supabase sees Vercel's IP for
  every visitor and its per-IP limits act as one global bucket. The app must limit per real client IP
  (`x-forwarded-for` first entry, then `x-real-ip`; on Vercel these are set by the platform).
- Over the limit: server actions return the message "Too many attempts. Try again in a few minutes."
  API routes return `429` with `{ error: "Too many requests" }` and a `Retry-After` header (seconds to window end).

| Bucket     | Applies to                                                                                                    | Key                          | Limit         |
| ---------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------- | ------------- |
| `sign-in`  | sign-in action                                                                                                | IP                           | 10 / 5 min    |
| `register` | register action                                                                                               | IP                           | 5 / hour      |
| `email`    | forgot password, resend confirmation                                                                          | IP, and separately the email | 3 / hour each |
| `import`   | `api/activities/upload-url`, `api/activities/import`, `api/import-jobs` (POST), import action                 | user                         | 60 / hour     |
| `analyse`  | `api/activities/[id]/analyse`, `api/analysis/recheck`                                                         | user                         | 30 / hour     |
| `write`    | every other server action that writes (activities new/edit/delete, settings, zones, body, data export/delete) | user                         | 120 / min     |

Reads (pages, GET of import-job status) are not limited.

## Calls made after review (designer's calls, not discussed with the owner)

- **Links work on any device.** Confirmation and reset emails use `token_hash` links to a new
  `/auth/confirm?token_hash=…&type=signup|recovery` route that calls `verifyOtp`. The PKCE
  `exchangeCodeForSession` breaks when the link is opened in another browser. Custom email templates go in
  `supabase/templates/` (`confirmation.html`, `recovery.html`), are wired in `config.toml`, and are copied
  into the hosted dashboard (README step). `/auth/callback` is kept only if something still needs it; otherwise it is removed.
- **Reset only from a recovery link.** After `/auth/confirm` verifies a `recovery` token, it sets a short-lived
  (15 min) httpOnly cookie. `/reset-password` and its action refuse without it, send the user to
  `/forgot-password`, and clear it after saving. No change-password for an ordinary session (still a non-goal).
- **Profile row by database trigger.** A migration adds an `after insert on auth.users` trigger that
  inserts `profiles (user_id)`, plus a backfill for existing users. The upsert in the callback goes.
  Regenerate `database.types.ts` only if the types change.
- **Owner's existing account** (magic link, no password) moves over with "Forgot password". The README says so.

## Left to the builder

- Component structure and shared form pieces between login / register / forgot / reset.
- Whether "signed-in user on /login → /" lives in middleware or the page.
- Exact copy for minor states, keeping the tone of the existing login card.
