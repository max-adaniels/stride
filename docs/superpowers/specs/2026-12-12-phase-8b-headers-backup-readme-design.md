# Phase 8b: security headers, backup and README — design

Date: 2026-12-12. The owner handed every decision to the builder; all choices below are the builder's.

## Intent

Close the launch checklist items that are not features: the browser should refuse anything the app does not need (scripts from elsewhere, framing, sniffing), there must be a known way to keep and restore a copy of the data, and the README should describe Stride as it is now.

## Goals

- Security headers on every response, matching the technical requirements (§5): a Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy: same-origin`, HTTPS only (HSTS: Vercel already sends `max-age=63072000; includeSubDomains; preload`).
- A written backup routine that works on Supabase's free plan, and a tried restore path.
- README brought up to date (Phases 6 to 8a), with install, backup and restore notes.
- The launch checklist updated: the AI summary line removed (7d skipped), done items ticked.

## Non-goals

- An automatic backup job (the repository is public; an encrypted job is more moving parts than one person's monthly download needs).
- A CSP violation-report endpoint.
- Rate limiting (the only rate-limited route was the skipped AI summary).

## Anti-goals

- A header that breaks a page that works today (maps, charts, import worker, offline worker, theme switch).

## Approaches considered (CSP)

1. **Nonce-based policy set in the middleware, with `'strict-dynamic'`. Chosen.**
   - The middleware already runs on every page.
   - Next.js reads the nonce from the policy header and puts it on its own scripts.
   - No `'unsafe-inline'` for scripts.
2. **Static policy in `next.config` with `script-src 'self' 'unsafe-inline'`.** Simpler, but it allows any injected inline script, which defeats most of the point.
3. **Hashes of inline scripts.** Next's inline scripts change with every page, so hashes don't work.

**Rollout:** the policy ships as `Content-Security-Policy-Report-Only` first.

- The signed-in pages (map, charts, import worker) can't be reached by the end-to-end tests, which have no test sign-in until 8c.
- So the live site reports any violation in the browser console without breaking anything.
- After a live check of every page shows no reports, a one-line follow-up switches it to enforce. The other headers are enforced at once.

## Design

**Policy** (`src/lib/security/csp.ts`, `contentSecurityPolicy({ nonce, dev, supabaseUrl })`):

- `default-src 'self'`
- `script-src 'self' 'nonce-<n>' 'strict-dynamic'` (plus `'unsafe-eval'` in development only, which React's dev tools need)
- `style-src 'self' 'unsafe-inline'` (React style attributes and charts)
- `img-src 'self' data: blob: https://api.maptiler.com https://tile.openstreetmap.org`
- `font-src 'self'`
- `connect-src 'self' <supabase origin> <supabase wss origin> https://api.maptiler.com https://tile.openstreetmap.org`
- `worker-src 'self' blob:`, `manifest-src 'self'`
- `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`
- No `upgrade-insecure-requests` (builder's call during the build): HSTS already forces HTTPS, browsers ignore it in report-only mode, and enforced it would break the production build the end-to-end tests serve over http.

**Middleware:**

- Makes a fresh random nonce per request.
- Sets it on the request (`x-nonce`, and the policy header, so Next.js nonces its scripts) and the policy on the response, including redirects.
- The root layout reads `x-nonce` and passes it to the theme provider, whose small inline script would otherwise be blocked.

**Other headers** (`next.config.ts` `headers()`, all paths):

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: same-origin`
- `X-Frame-Options: DENY`
- `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
- `Cross-Origin-Opener-Policy: same-origin`

**Backup (README):**

- On Supabase's free plan, backups are neither kept for download nor restorable. Supabase recommends regular exports.
- Routine: once a month, and before any risky change, Settings → Your data → Export my data. Keep the zip off the laptop too (cloud drive or USB stick).
- Restore: the zip holds every original watch file, so importing them on `/import` rebuilds runs, analysis and comparisons. Body log and settings are in the zip's CSV/JSON for re-entry. The restore is tried once on a non-production database when Phase 8c adds the local test sign-in.

## Tests

- **Unit:**
  - The policy builder: each directive, the nonce, dev versus production, and the Supabase origin with its `wss` twin.
  - The middleware: a policy header on normal and redirect responses, and a different nonce on each call.
  - The config's headers list.
- **End to end:**
  - `/login` carries every header.
  - The policy's nonce matches the page's scripts.
  - No policy violation is reported in the console on `/login` (light and dark).

## Left to the builder

Header file layout, README wording (in the owner's existing voice), the exact checklist ticks.
