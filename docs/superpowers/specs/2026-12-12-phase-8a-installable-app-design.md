# Phase 8a: installable app and offline reading — design

Date: 2026-12-12. Feature: F18. The owner handed all decisions to the builder ("do what you want"); every choice below is the builder's call.

## Intent

Open Stride from the phone's home screen in one tap after a run. It should look and behave like an app: own icon, no browser bar. If there is no signal, pages already viewed still open, clearly marked as saved data.

## Phase 8 split (builder's call)

- **8a (this doc):** installable app and offline reading.
- **8b:** security headers, backup note, README, launch checklist.
- **8c:** journey tests with a test sign-in, Lighthouse and accessibility passes, empty and error state review.

The backup will be a monthly "Export my data" download done by hand, plus whatever Supabase's free plan keeps. There will be no automatic backup, because the repo is public.

## Goals

- Installable on Android (Chrome) and iPhone (Safari "Add to Home Screen"): name "Stride", teal icon, standalone display, start page Dashboard.
- Offline: any page the owner has opened before loads without a connection, with the banner "Offline, showing saved data".
- A page never opened before shows a short offline page with a link to the Dashboard.
- Import, sign-in and every save keep needing a connection. They fail as they do today, and nothing is queued.
- Signing out (or Delete everything, or an expired session) removes every saved page from the phone.

## Non-goals

- Offline map tiles: the map area stays blank offline.
- Saving or editing while offline.
- Push notifications.
- Background sync.
- An "install" button inside the app.

## Anti-goals

- Showing stale data as if it were current: the banner must say it is saved data.
- Private pages left on the phone after signing out.
- An app update stuck behind an old cached page while online. Pages are always fetched fresh when there is a connection.

## Approaches considered

1. **A small hand-written service worker** (`public/sw.js`) plus Next's built-in manifest and icon files. **Chosen.**
   - No new dependency.
   - About 100 lines, fully testable.
   - It does only what F18 asks.
2. **A service worker library** (Serwist / next-pwa).
   - It adds a build plugin and a dependency to Next 15's build.
   - Its precaching is more than one user needs.
   - It's harder to see exactly what gets stored.
3. **No service worker, only a manifest** (installable, no offline). This fails the F18 offline criterion.

## Design

**Manifest** (`src/app/manifest.ts`, served at `/manifest.webmanifest`):

- name and short_name "Stride";
- description from the layout;
- start_url "/";
- display "standalone";
- background_color `#f6f4ef`, theme_color `#0b6e69`;
- icons: 192 and 512 PNG, plus a 512 "maskable" one.

The layout's viewport gets `themeColor`, and the metadata gets `appleWebApp` (title "Stride", capable).

**Icons:**

- Drawn with `next/og` `ImageResponse` at build time.
- Files:
  - `src/app/icon.tsx`: browser tab icon, 32 px.
  - `src/app/apple-icon.tsx`: iPhone icon, 180 px.
  - Route handlers `src/app/icons/[size]/route.tsx` for `/icons/192.png`, `/icons/512.png` and `/icons/maskable-512.png`. If `[size].png` segments are awkward in the App Router, use three static route folders instead; this is left to the builder.
- Look: a teal (`#0b6e69`) square with a warm off-white (`#f6f4ef`) route line that ends in a dot. The maskable version keeps the mark inside the central 80 % safe zone.
- It replaces the default `favicon.ico`.

**Public paths:**

- `/manifest.webmanifest`, `/sw.js` and the icon paths are reachable without signing in.
- They are added to the public list in `src/lib/auth/access.ts`, as exact paths, with a test.
- They contain nothing personal.

**Service worker** (`public/sw.js`, a plain script, registered only in production builds):

- Cache names are `stride-pages-v1` and `stride-static-v1`. Activating a new version deletes any `stride-*` cache not in the current list.
- **Navigations** (GET, `mode: "navigate"`, same origin), when the path is not `/login`, `/auth/*`, `/api/*` or `/import`:
  - Network first.
  - A 200, non-redirected response is stored in `stride-pages` under the URL without the hash.
  - On network failure it serves the stored copy. With no stored copy, it serves a small inline HTML offline page that says "You're offline and this page hasn't been saved yet." with a link to `/`.
- **`/_next/static/*`** (hashed and immutable): cache first, stored in `stride-static`.
- **Everything else** passes through untouched:
  - React Server Component requests (header `RSC: 1`). When one fails offline, Next falls back to a full page load, which is served from the page cache.
  - Map tiles.
  - The Supabase API.
  - Server actions (POST).
- URLs are built with `new URL(path, self.location.origin)` (project rule).
- `skipWaiting` and `clients.claim` are used, so a new deploy takes over on the next load.

**Clearing:** a client component on `/login` deletes every `stride-*` cache through the window's Cache API. Every way out of the app (sign out, Delete everything, an expired session, the owner lock) ends on `/login`.

**Registration:** a client component in the root layout registers `/sw.js` when `navigator.serviceWorker` exists and `process.env.NODE_ENV === "production"`, after the page's `load` event.

**Banner:** a client component `OfflineBanner` in the signed-in layout.

- When `navigator.onLine` is false (it listens to `online` and `offline`), it shows a top bar with the text "Offline, showing saved data".
- It uses `role="status"` and the `surface-2` style. It's hidden when online.

## Tests

- **Unit:**
  - The service worker logic is loaded into a fake worker scope: what gets stored, what passes through, the offline fallback, and old caches removed on activate.
  - The public path list.
  - The manifest fields.
  - Banner show and hide, plus axe.
  - Clearing on `/login`.
  - Registration only in production.
- **End to end, signed out:**
  - `/manifest.webmanifest` returns JSON named Stride.
  - `/sw.js` returns JavaScript, not the login page.
  - The icons are PNGs.
- **Live:** install on the owner's phone, open a run, switch to airplane mode, and reopen it.

## Left to the builder

The exact icon drawing, the offline page styling (inline, light/dark aware), the icon route layout, and the file names of the client components.
