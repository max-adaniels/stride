# Themes and motion redesign: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Five full-personality themes with a picker, and premium motion and polish on every screen of Stride.

**Architecture:** Themes are CSS custom-property blocks keyed by `html[data-theme]` (colour, font, radius, border, shadow, motion), switched by `next-themes`. Page changes use React 19.3's `ViewTransition` with Next's `experimental.viewTransition`; theme changes use `document.startViewTransition` with a circle reveal. All other motion is CSS plus two small client helpers (count-up, reduced-motion hook). No animation library.

**Tech Stack:** Next.js 15.5 App Router, React 19.3 (`ViewTransition`), Tailwind v4 (`@theme inline`), next-themes 0.4, Recharts 3, MapLibre 6, Supabase Postgres + pgTAP, Vitest + Testing Library + vitest-axe, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-themes-and-motion-design.md`

## Global Constraints

- Stored theme values, exactly: `system`, `light`, `dark`, `track`, `night`, `race`, `trail`. `system`, `light` and `dark` are the Calm theme.
- Palettes: copy the hex values from the spec's table verbatim. Calm keeps today's values.
- Contrast: `ink`, `muted`, `strength`, `ok`, `watch`, `problem` at least 4.5:1 on `bg`, `surface`, `surface-2`; `primary` at least 3:1 on `bg` and `surface`; `on-primary` at least 4.5:1 on `primary`.
- Motion tokens: `--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`, `--dur-fast: 120ms`, `--dur-base: 220ms`, `--dur-slow: 450ms`; theme circle reveal 600 ms; count-up 700 ms; route draw 1.2 s; chart draw 600 ms; stagger 40 ms, first 12 items only, whole entrance under 600 ms.
- Animate only `transform`, `opacity`, `clip-path`, `filter` (disclosure height via `grid-template-rows` is the one exception).
- Reduced motion (`prefers-reduced-motion: reduce`): no animations at all, `startViewTransition` skipped, numbers render final values, charts and routes render complete.
- No `startViewTransition`: theme and page change instantly and still work.
- Hover-only effects sit inside `@media (hover: hover) and (pointer: fine)`.
- No new npm dependencies. One new font file (Archivo variable, wght + wdth, OFL) in `src/app/fonts/` with its licence file; downloading it needs the owner's yes in chat first.
- Body text stays Inter at today's size and line height; numbers keep `tabular-nums`.
- Copy stays the same everywhere except the Settings theme control. When page text changes, update e2e tests that assert on it in the same task.
- Web Worker fetches (unchanged here): `new URL(path, self.location.origin)`.
- Repo is public: no personal data in any file.
- Git: branch `feature/themes-and-motion` (already created from `origin/main`). Do **not** commit during the build; the owner is asked once at the end. Commits use `git commit -F <msgfile>` with no Claude attribution trailer.
- Windows, PowerShell 5.1: no `&&`. Edit files with the Edit and Write tools, never shell patch scripts.
- While building, run only new and affected tests; full suites once at the end (Task 13).
- Visual checks in Firefox first (owner's browser), then the iPhone Safari checklist.

## Review Focus

1. **Theme changed while a page transition is still running** (click quick switch right after a nav click) → no stuck overlay or half-applied theme; the final theme is on `<html>`. (Task 5 test: `withViewTransition` skips the transition when `document.activeViewTransition` exists, or awaits it.)
2. **Profile holds an unknown theme value** (old row, manual edit) → treated as `system`; the app does not crash and the picker shows Calm Auto. (Task 1 test: `themeFor("neon")`.)
3. **Count-up with zero, null or a formatted placeholder** (no runs this week, pace `—`) → renders the value as given, never `NaN` or a jump. (Task 7 test.)
4. **Browser back and forward** → pages still change (with or without animation) and the shared-element card does not duplicate. (Task 6 e2e: go to an activity, `page.goBack()`, list is visible once.)
5. **Reduced motion on** → after a page change and a theme change, `document.getAnimations()` is empty and numbers show final values at once. (Task 13 e2e.)

---

## File structure

- Create `src/lib/themes.ts`: theme list and lookups.
- Create `src/lib/motion.ts`: reduced-motion check and hook, `withViewTransition`.
- Create `src/components/theme/theme-color-meta.tsx`, `theme-menu.tsx`, `theme-picker.tsx`.
- Create `src/components/count-up.tsx`.
- Create `src/app/(app)/settings/theme-action.ts`: `saveTheme`.
- Create `supabase/migrations/20261217000001_more_themes.sql`, `supabase/tests/themes.test.sql`.
- Create `src/app/fonts/archivo-latin-wdth-normal.woff2`, `ARCHIVO-OFL-LICENSE.txt`.
- Create `src/app/globals-css.test.ts` (contrast and token checks on `globals.css`).
- Modify `src/app/globals.css`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `next.config.ts`, `src/lib/profile.ts`, `src/components/ui/button.tsx`, `src/components/ui/field.tsx`, `src/components/shell/sidebar.tsx`, `src/components/shell/tab-bar.tsx`, `src/app/(app)/settings/settings-form.tsx`, both maps, the charts, the dashboard, activities and activity pages, loading/error pages, import, body, auth pages, and the 46 files with fixed radii.
- Modify `docs/04-design-brief.md` sections 2 to 4, add a "Motion" section.

---

### Task 1: Theme list, saved values and database

**Files:**

- Create: `src/lib/themes.ts`, `src/lib/themes.test.ts`, `supabase/migrations/20261217000001_more_themes.sql`, `supabase/tests/themes.test.sql`
- Modify: `src/lib/profile.ts` (line 36 enum)

**Interfaces:**

- Produces:
  - `THEME_IDS: readonly ["system","light","dark","track","night","race","trail"]`, `type ThemeId`.
  - `type ThemeInfo = { id: "calm" | "track" | "night" | "race" | "trail"; label: string; description: string; mode: "auto" | "light" | "dark"; statusBar: string | null }` and `PICKER_THEMES: ThemeInfo[]` (five entries, Calm first, `statusBar: null` for Calm).
  - `themeFor(id: string | undefined): ThemeId` (unknown → `"system"`).
  - `isDarkTheme(resolved: string | undefined): boolean` (`resolved` is next-themes' `resolvedTheme`: `light`, `dark`, `track`, ...; `dark`, `track`, `night` are dark).
  - `statusBarColour(resolved: string | undefined): string | null` (bg of the theme; `null` for `light`/`dark`/undefined).
  - `pickerIdFor(theme: ThemeId): ThemeInfo["id"]` (`system`/`light`/`dark` → `calm`).

- [ ] **Step 1: Write failing tests** in `src/lib/themes.test.ts`: `THEME_IDS` equals the seven values in order; `profileSchema` (from `profile.ts`) accepts `"race"` and rejects `"neon"`; `themeFor("neon") === "system"`, `themeFor(undefined) === "system"`, `themeFor("trail") === "trail"`; `isDarkTheme` is true for `dark`, `track`, `night` and false for `light`, `race`, `trail`, `undefined`; `statusBarColour("night") === "#0B1426"`, `statusBarColour("light") === null`; `pickerIdFor("dark") === "calm"`; `PICKER_THEMES.map(t => t.id)` equals `["calm","track","night","race","trail"]`. Also read the migration file text and assert it contains each of the seven values.
- [ ] **Step 2: Run** `npx vitest run src/lib/themes.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `src/lib/themes.ts`; change `profile.ts` to `z.enum(THEME_IDS)`. Migration: drop and re-add the `profiles.theme` check with the seven values (find the existing constraint name with `\d profiles` locally or name it via `alter table ... drop constraint if exists profiles_theme_check`). Labels: Calm, Track, Night run, Race day, Trail. Descriptions (one short line each, from the spec's "Idea" row).
- [ ] **Step 4: pgTAP** `supabase/tests/themes.test.sql`: `lives_ok` updating a profile's theme to `'race'`; `throws_ok` updating to `'neon'` with SQLSTATE `23514`.
- [ ] **Step 5: Run** `npx vitest run src/lib/themes.test.ts` → PASS. pgTAP runs in CI's `db` job (`supabase test db`); run it locally only if the local Supabase stack is up.

### Task 2: Font and per-theme CSS tokens

**Files:**

- Create: `src/app/fonts/archivo-latin-wdth-normal.woff2`, `src/app/fonts/ARCHIVO-OFL-LICENSE.txt`, `src/app/globals-css.test.ts`
- Modify: `src/app/globals.css`, `src/app/layout.tsx` (load Archivo with `localFont`, `variable: "--font-archivo"`, `weight: "100 900"`)

**Interfaces:**

- Produces CSS variables per theme: the colour tokens; `--font-heading-src`, `--heading-stretch` (`100%` / `125%` / `62.5%`), `--heading-tracking`; `--r-card`, `--r-control`; `--card-border` (shorthand, e.g. `2px dashed var(--border)`); `--card-shadow`, `--card-shadow-hover`; motion tokens `--ease-out`, `--ease-spring`, `--dur-fast`, `--dur-base`, `--dur-slow`.
- Produces Tailwind utilities via `@theme inline`: `rounded-card`, `rounded-control`, `shadow-card`, `font-heading`, `font-display`. Plus plain classes in `globals.css`: `.card` (surface, `--card-border`, `--r-card`, `--card-shadow`), `.lift` (hover lift, pointer devices only), `.press` (scale 0.97 on `:active`).

- [ ] **Step 1: Ask the owner** in chat to approve downloading Archivo (variable, weight and width axes, OFL, about 60 to 90 KB) from the Fontsource package files on jsDelivr (`@fontsource-variable/archivo`, file `archivo-latin-wdth-normal.woff2`) plus the OFL text. Wait for yes. If declined: Track and Race day use Manrope at 800 with `--heading-tracking` changes instead, and record a ruling.
- [ ] **Step 2: Write the failing test** `src/app/globals-css.test.ts`: read `globals.css` as text (`fs`), parse each block `:root`, `[data-theme="dark"]`, `[data-theme="track"]`, `[data-theme="night"]`, `[data-theme="race"]`, `[data-theme="trail"]` into token maps (light Calm is `:root`), and for each assert the Global Constraints contrast pairs (WCAG relative luminance). Also assert each theme block defines `--r-card`, `--r-control`, `--card-border`, `--card-shadow`, and that a `@media (prefers-reduced-motion: reduce)` rule contains `::view-transition-group(*)` with `animation: none`.
- [ ] **Step 3: Run** `npx vitest run src/app/globals-css.test.ts` → FAIL.
- [ ] **Step 4: Implement** `globals.css`: rename `.dark` to `[data-theme="dark"]` and update `@custom-variant dark` to `(&:where([data-theme="dark"], [data-theme="dark"] *, [data-theme="track"], [data-theme="track"] *, [data-theme="night"], [data-theme="night"] *))`; add the four theme blocks with the spec's values and personality rows; `h1,h2,h3` use `var(--font-heading-src)`, `font-stretch: var(--heading-stretch)`, `letter-spacing: var(--heading-tracking)`; add the motion tokens, `.card`, `.lift`, `.press`, and the reduced-motion view-transition rule.
- [ ] **Step 5: Run** the test → PASS.

### Task 3: Theme switching wiring, status bar and maps

**Files:**

- Create: `src/components/theme/theme-color-meta.tsx`, `src/components/theme/theme-color-meta.test.tsx`
- Modify: `src/app/layout.tsx`, `src/app/(app)/activities/[id]/route-map.tsx`, `src/app/(app)/settings/zone-map.tsx`, `src/app/(app)/activities/[id]/route-map.test.tsx`

**Interfaces:**

- Consumes: `THEME_IDS`, `isDarkTheme`, `statusBarColour` (Task 1).
- Produces: `<ThemeColorMeta />` (client, renders nothing; sets `content` on both `meta[name="theme-color"]` to `statusBarColour(resolvedTheme)`, or restores `#f6f4ef` / `#101418` when it is `null`).

- [ ] **Step 1: Failing tests:** `theme-color-meta.test.tsx` renders two meta tags, mocks `next-themes` `useTheme` to `resolvedTheme: "race"` and asserts both have `#F4F4F1`; with `"light"` asserts the originals. Update `route-map.test.tsx` to assert the dark map style is used for `resolvedTheme: "night"`.
- [ ] **Step 2: Run** both → FAIL.
- [ ] **Step 3: Implement:** `ThemeProvider` gets `attribute="data-theme"`, `themes={["light","dark","track","night","race","trail"]}`, `defaultTheme="system"`, `enableSystem`; render `<ThemeColorMeta />` inside it. Maps use `isDarkTheme(resolvedTheme)`.
- [ ] **Step 4: Run** both, plus `npx vitest run src/app/(app)/settings` → PASS. `npx playwright test e2e/install.spec.ts` → PASS (still two `theme-color` tags).

### Task 4: Shapes sweep and shared micro-interactions

**Files:**

- Modify: the files found by `rg -l "rounded-\[1[02]px\]|rounded-xl|shadow-\[0_1px_2px" src`, `src/components/ui/button.tsx`, `src/components/ui/field.tsx`, `src/components/auth/submit-button.tsx`, `src/components/shell/sidebar.tsx`, `src/components/shell/tab-bar.tsx`
- Test: `src/components/ui/button.test.tsx` (create), `src/components/shell/shell.test.tsx`

**Interfaces:**

- Produces: `Button` prop `pending?: boolean` (shows a spinner, keeps width, sets `aria-busy`, keeps the label in the accessible name); `.card`, `.lift`, `.press` applied to cards, rows and buttons.

- [ ] **Step 1: Failing tests:** `button.test.tsx`: `<Button pending>Save</Button>` has accessible name `Save`, `aria-busy="true"`, and is disabled; the class list includes `press`. `shell.test.tsx`: the active nav marker element has `style` `view-transition-name: nav-marker` (sidebar) and `tab-marker` (tab bar), so it slides between items.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** replace card radius/border/shadow classes with `card` (or `rounded-card`), control radii with `rounded-control`; Button gets `press`, a hover sheen on `primary` (pseudo-element, pointer devices only), `pending`; Field's focus ring grows in (`outline-offset` + `box-shadow` transition, `--dur-fast`) and its error text enters with a 4 px slide and fade; `submit-button.tsx` uses `pending`. Sidebar and tab bar markers get the `view-transition-name`s above and icons a spring bounce on `aria-current` change (CSS `@starting-style` or keyframe keyed on `[aria-current=page] svg`).
- [ ] **Step 4: Verify:** `rg --count "rounded-\[1[02]px\]" src` prints nothing. Run `npx vitest run src/components src/app/(app)/activities src/app/(app)/settings` → PASS.

### Task 5: Theme change with circle reveal, quick switch and saving

**Files:**

- Create: `src/lib/motion.ts`, `src/lib/motion.test.ts`, `src/app/(app)/settings/theme-action.ts`, `src/app/(app)/settings/theme-action.test.ts`, `src/components/theme/theme-menu.tsx`, `src/components/theme/theme-menu.test.tsx`
- Modify: `src/components/shell/sidebar.tsx`, `src/app/globals.css`

**Interfaces:**

- Consumes: `ThemeId`, `PICKER_THEMES`, `pickerIdFor` (Task 1).
- Produces:
  - `prefersReducedMotion(): boolean`, `usePrefersReducedMotion(): boolean`.
  - `withViewTransition(update: () => void, opts?: { kind?: "theme" | "page"; origin?: { x: number; y: number } }): Promise<void>`: runs `update` directly when reduced motion is on or `document.startViewTransition` is missing; otherwise sets `html[data-vt=kind]`, sets `--vt-x`/`--vt-y` from `origin`, starts the transition, and clears the attribute when `finished` settles. If a transition is already running, it calls `skipTransition()` on it first.
  - `saveTheme(theme: ThemeId): Promise<{ ok: boolean }>` (server action; validates with `z.enum(THEME_IDS)`; updates the signed-in user's profile row; `{ ok: false }` when signed out or invalid).
  - `<ThemeMenu />`: menu button "Theme" in the sidebar footer; items are the five picker themes (Calm item uses `system`).

- [ ] **Step 1: Failing tests:** `motion.test.ts`: with `startViewTransition` undefined, `withViewTransition(fn)` calls `fn` once synchronously and leaves no `data-vt`; with a fake `startViewTransition` and reduced motion off, it is called and `data-vt="theme"` is set then removed after `finished` resolves; with `matchMedia` reduced, the fake is not called; when a fake active transition exists, its `skipTransition` is called. `theme-action.test.ts`: invalid value returns `{ ok: false }` without a DB call; valid value updates `profiles` for the user (mock the Supabase server client as other action tests do). `theme-menu.test.tsx`: button has `aria-haspopup="menu"`, opens on click, Escape closes and returns focus, choosing "Race day" calls `setTheme("race")` and `saveTheme("race")`; axe has no violations.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the three modules and CSS: `html[data-vt="theme"]::view-transition-new(root)` animates `clip-path: circle(0 at var(--vt-x) var(--vt-y))` to `circle(150vmax at ...)` over 600 ms `--ease-out`; old root stays still. Place `<ThemeMenu />` at the bottom of the sidebar (icon-only at 72 px with `title` and `aria-label`, label shown at `lg`).
- [ ] **Step 4: Run** the three tests → PASS.

### Task 6: Themed page changes and the shared activity element

**Files:**

- Modify: `next.config.ts` (`experimental: { viewTransition: true }`), `src/app/(app)/layout.tsx`, `src/app/globals.css`, `src/app/(app)/activities/activity-row.tsx`, the dashboard's last-run card in `src/app/(app)/(home)/dashboard-view.tsx`, the activity title block in `src/app/(app)/activities/[id]/page.tsx`
- Test: `e2e/shell.spec.ts`, `src/app/(app)/activities/activity-row.test.tsx`

**Interfaces:**

- Consumes: none from earlier tasks beyond CSS tokens.
- Produces: `<ViewTransition name="page">` around `{children}` inside `<main>`; `<ViewTransition name={`activity-${id}`}>` on the row's title block, the last-run card, and the activity page's title block.

- [ ] **Step 1: Failing tests:** `activity-row.test.tsx` asserts the row renders inside a `ViewTransition` with name `activity-<id>` (mock `react`'s `ViewTransition` to render a `data-vt-name` wrapper). `e2e/shell.spec.ts` adds: open Activities, open the first activity, `page.goBack()`, the activities heading is visible and the list's first row appears exactly once.
- [ ] **Step 2: Run** `npx vitest run src/app/(app)/activities/activity-row.test.tsx` → FAIL; the e2e test may pass already (it guards the back button) — note it.
- [ ] **Step 3: Implement** the wrappers and per-theme CSS on `::view-transition-old(page)` / `::view-transition-new(page)` under `html[data-theme=...]` with the spec's page-change table (Calm also for `light`/`dark`). Night run's headlamp origin uses `--vt-x`/`--vt-y`, set from the last pointerdown on a nav link (small listener in the sidebar and tab bar). Race day's finish tape: view-transition pseudo-elements cannot have `::before`, so reveal the new page with `clip-path: inset(0 100% 0 0)` → `inset(0)` and draw the red bar as a 6 px `box-shadow` on its leading edge (or a `linear-gradient` mask edge). All page animations at most `--dur-slow`.
- [ ] **Step 4: Run** the unit test and `npx playwright test e2e/shell.spec.ts` → PASS. Check in Firefox (built-in browser pane on `npm run dev`): each theme's page change runs and nothing flashes.

### Task 7: Race-clock numbers

**Files:**

- Create: `src/components/count-up.tsx`, `src/components/count-up.test.tsx`
- Modify: `src/app/(app)/(home)/dashboard-view.tsx`, `src/app/(app)/activities/[id]/stat-tile.tsx`
- Test: `src/app/(app)/(home)/dashboard-view.test.tsx`

**Interfaces:**

- Consumes: `usePrefersReducedMotion` (Task 5).
- Produces: `<CountUp value: number | null; format: (n: number) => string; durationMs?: number /* 700 */; fallback?: string /* "—" */ />`. Renders visually hidden final text and an `aria-hidden` animated span; `null` renders `fallback` without animating; eases with `--ease-out` equivalent in JS (`1 - (1 - t) ** 4`); runs once on mount via `requestAnimationFrame`.

- [ ] **Step 1: Failing tests:** `count-up.test.tsx`: `value={8.43} format={km}` has the accessible text `8.43 km` immediately; under reduced motion the visible text is `8.43 km` on first render; `value={null}` shows `—`; `value={0}` shows `0.00 km` and never `NaN`; with fake timers and mocked `requestAnimationFrame`, the visible text reaches the final value after 700 ms. Existing `dashboard-view.test.tsx` assertions on numbers still find them by accessible text.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** and use `CountUp` for the dashboard's week distance, run count, time and the activity's stat tiles (distance, time, pace; pace formatted from seconds per km). Big numbers use `font-display`.
- [ ] **Step 4: Run** `npx vitest run src/components/count-up.test.tsx src/app/(app)/(home) src/app/(app)/activities/[id]` → PASS.

### Task 8: Drawing routes, charts and bars

**Files:**

- Modify: `src/app/(app)/activities/[id]/route-map.tsx`, `src/app/(app)/activities/route-thumb.tsx`, `src/app/(app)/activities/[id]/metric-chart.tsx`, `src/app/(app)/compare/overlay-chart.tsx`, `src/components/trend-chart.tsx`, `src/app/(app)/activities/[id]/zone-bar.tsx`, `src/components/streak-flame.tsx`, `src/app/(app)/settings/zone-map.tsx`
- Test: the existing tests beside each file

**Interfaces:**

- Consumes: `usePrefersReducedMotion` (Task 5).

- [ ] **Step 1: Failing tests:** `metric-chart.test.tsx` and the trend chart test assert `isAnimationActive` is true by default and false under reduced motion (mock the hook); `route-map.test.tsx` asserts the route layer's `line-gradient`/`line-trim-offset` animation is started only when reduced motion is off (spy on the map mock's `setPaintProperty`); `streak-flame` test asserts the `flicker` class is absent under reduced motion.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** charts animate 600 ms `ease-out` and morph on range change; map route draws over 1.2 s by stepping `line-trim-offset` (MapLibre `line-trim-offset` needs `lineMetrics: true` on the source), then start/finish markers scale in; route thumbnails draw with SVG `stroke-dashoffset` on first view and on row hover; zone bar segments fill from left with `transform: scaleX`; streak flame grows in and flickers slowly (paused when `document.hidden`); privacy-zone circles scale from centre.
- [ ] **Step 4: Run** the affected tests → PASS.

### Task 9: Page entrances and reveals

**Files:**

- Modify: `src/app/(app)/(home)/dashboard-view.tsx`, `src/app/(app)/activities/page.tsx` (or its list component), `src/app/(app)/activities/[id]/coaching-panel.tsx`, `src/app/(app)/activities/[id]/disclosure.tsx`, `src/app/(app)/settings/settings-form.tsx` sections, `src/app/(app)/trends/*`, `src/app/(app)/body/*`, the six `loading.tsx` files, `src/app/(app)/error.tsx`, `src/app/(app)/activities/error.tsx`, `src/app/not-found.tsx`, `src/app/globals.css`
- Test: `src/app/(app)/activities/[id]/coaching-panel.test.tsx`, `collapsible-tables.test.tsx`

**Interfaces:**

- Produces CSS: `.enter` (fade and 12 px rise using `@starting-style`, `--dur-slow`), `.stagger > *` using `--i` set inline (`style={{ "--i": index }}`, capped at 11), `.reveal` (scroll-driven `animation-timeline: view()` where supported, otherwise visible), `.skeleton` shimmer.

- [ ] **Step 1: Failing tests:** coaching panel findings carry `reveal` and an `--i` index; `disclosure` uses a `grid-template-rows` container whose open state is `1fr` and closed `0fr`, with the chevron rotated by `aria-expanded`; activities list rows after the 12th have no `--i`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the classes and apply: dashboard tiles stagger; activities rows stagger (first 12); filtering crossfades with `ViewTransition` (no name) around the list; findings reveal with the colour bar sweeping down first; settings sections stagger; trends and body entries enter; loading skeletons shimmer and hand over with a crossfade; error and not-found messages rise in.
- [ ] **Step 4: Run** the affected tests → PASS.

### Task 10: Theme picker in Settings

**Files:**

- Create: `src/components/theme/theme-picker.tsx`, `src/components/theme/theme-picker.test.tsx`
- Modify: `src/app/(app)/settings/settings-form.tsx` (replace the Theme select, lines ~196 to 210)

**Interfaces:**

- Consumes: `PICKER_THEMES`, `pickerIdFor`, `ThemeId` (Task 1); `withViewTransition` (Task 5).
- Produces: `<ThemePicker value: ThemeId; onChange: (t: ThemeId) => void />` rendering a `radiogroup` labelled "Theme" with five radio cards (`name="theme"` inputs so the form submits it); each card has `data-theme` of its own theme (Calm card follows the current Calm choice) and a live mini preview; the Calm card has an Auto / Light / Dark segmented control (three radios named `calm-mode`, not submitted; they set the `theme` value).

- [ ] **Step 1: Failing tests:** radiogroup named "Theme" has five radios with labels Calm, Track, Night run, Race day, Trail; arrow keys move selection; choosing Race day calls `onChange("race")`; with `value="dark"` the Calm radio is checked and the Dark mode option is checked; choosing Auto calls `onChange("system")`; the form's `FormData` has `theme=race` after choosing Race day; axe has no violations.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement:** cards tilt up to 4° toward the pointer (pointer devices only), the selected ring springs in; choosing previews the whole page through `withViewTransition(() => setTheme(t), { kind: "theme", origin })`; Save keeps the existing action.
- [ ] **Step 4: Run** `npx vitest run src/components/theme src/app/(app)/settings` → PASS. Any e2e or journey asserting the old Theme `<select>` is updated in this task (`rg -n "Theme" e2e journeys`).

### Task 11: Import, body log and sign-in pages

**Files:**

- Modify: `src/app/(app)/import/*` (drop area, per-file progress, finished count), `src/app/(app)/body/*` (new entry slide-in), `src/components/auth/auth-card.tsx`, `src/app/login/page.tsx`, `src/app/register/page.tsx`, `src/app/forgot-password/page.tsx`, `src/app/reset-password/page.tsx`, `src/app/globals.css`
- Test: existing import and auth tests beside these files

**Interfaces:**

- Consumes: `CountUp` (Task 7), `.enter` (Task 9).
- Produces: `.auth-backdrop` (slow drifting gradient mesh from the theme's `primary`, `surface-2` and `bg`; `animation-play-state: paused` under reduced motion and when hidden); `AuthCard` wrapped in `<ViewTransition name="auth-card">` so moving between sign in, register and forgot password morphs the card.

- [ ] **Step 1: Failing tests:** import progress bar has `role="progressbar"` with `aria-valuenow` and animates `transform: scaleX` (class `progress-fill`); a finished file shows a check icon with text "Imported" unchanged; auth card renders inside a `ViewTransition` named `auth-card`; drop area gets `data-dragging="true"` on drag-over.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Copy unchanged.
- [ ] **Step 4: Run** `npx vitest run src/app/(app)/import src/app/(app)/body src/components/auth src/app/login src/app/register` and `npx playwright test e2e/auth.spec.ts` → PASS.

### Task 12: Visual polish pass and design brief

**Files:**

- Modify: page files as needed for type scale, spacing and depth; `docs/04-design-brief.md`

- [ ] **Step 1:** With `npm run dev` in the built-in browser (Firefox-like check first, then Chromium), screenshot Dashboard, Activities, an activity, Trends, Settings and Sign in in all five themes at 375 px and 1280 px. Fix: one big number per screen in `font-display`; page titles in the theme heading font; 4 px grid spacing; card padding 16 px phone, 24 px desktop; no flat block beside a bordered one; no horizontal scroll at 375 px.
- [ ] **Step 2:** Rewrite design brief sections 2 to 4 for the themes (tables from the spec) and add a "Motion" section with the tokens and rules.
- [ ] **Step 3: Run** `npx vitest run` for touched folders → PASS.

### Task 13: Reduced motion check and full verification

**Files:**

- Create: `e2e/motion.spec.ts`

- [ ] **Step 1: Write** `e2e/motion.spec.ts` with `test.use({ reducedMotion: "reduce" })`: open the dashboard, click Activities, then switch theme with the quick switch; after each, `await page.evaluate(() => document.getAnimations().length)` is `0`; `html` has `data-theme="race"` after the switch and after a reload. A second test without reduced motion: the quick switch sets `data-theme="night"` and it survives reload.
- [ ] **Step 2: Run** `npx playwright test e2e/motion.spec.ts` → PASS.
- [ ] **Step 3: Full checks** (as CI defines them): `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build`. Expected: all exit 0. Journeys and pgTAP run in CI's `db` job.
- [ ] **Step 4:** Give the owner the iPhone Safari checklist: each theme's page change, theme circle reveal from the tapped point, card-to-activity morph, count-ups, map route draw, status-bar colour per theme, Reduce Motion on (Settings, Accessibility, Motion) gives instant cuts, no horizontal scroll, tab bar marker slides.
- [ ] **Step 5:** Remind the owner the migration `20261217000001_more_themes.sql` must be applied to `stride-prod` by hand after merge. Ask before committing.
