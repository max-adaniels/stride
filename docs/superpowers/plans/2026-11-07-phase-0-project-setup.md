# Phase 0: Project Setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An empty Stride app that builds, passes CI checks, and shows the app shell (sidebar / bottom tab bar) with placeholder pages for every route, themed with the design-brief tokens in light and dark.

**Architecture:** Next.js 15 App Router. Routes under `src/app`; the shell lives in a layout used by every route except `/login`. Design tokens are CSS variables in `globals.css`, mapped into Tailwind. Nav items are defined once in `src/lib/nav.ts` and consumed by both the sidebar and the tab bar.

**Tech Stack:** Next.js 15, TypeScript, Tailwind CSS, shadcn/ui, lucide-react, next-themes, Vitest + Testing Library, Playwright, GitHub Actions, Vercel, Supabase CLI.

**Spec:** `docs/06-implementation-plan.md` (Phase 0), `docs/03-app-flow.md`, `docs/04-design-brief.md`, `docs/02-technical-requirements.md`

## Global Constraints

- Next.js 15 App Router, TypeScript strict.
- Fonts: Manrope 700/800 (headings), Inter 400/500/600 (body), via `next/font`; tabular numbers on numerals.
- Colour tokens (light / dark): bg #F6F4EF / #101418; surface #FFFFFF / #181D23; surface-2 #EEEBE3 / #212830; border #E3DFD5 / #2D353F; ink #16191D / #F1F3F5; muted #5B6470 / #A3ACB7; primary #0B6E69 / #4FC3BA; primary-hover #09564F / #7AD6CE; on-primary #FFFFFF / #0B1F1E; strength #2F7D4F / #6CC48F; ok #2A5DA8 / #7FA9E6; watch #B26A00 / #E5A650; problem #B3261E / #F2877F.
- Layout: sidebar 240 px (icons-only 72 px on tablet), phone bottom tab bar 64 px safe-area aware, content max width 1120 px, min viewport 360 px, tap targets 44x44 px.
- Nav items (exactly five, in order): Dashboard `/`, Activities `/activities`, Import `/import`, Trends `/trends`, Settings `/settings`. Lucide icons, 24 px, stroke 1.75. Active item: primary colour with 3 px indicator (sidebar left, tab bar top).
- Wordmark "Stride" in Manrope with a small teal dot after it.
- Respect `prefers-color-scheme` with theme System/Light/Dark; `prefers-reduced-motion`; skip-to-content link; visible 3 px primary focus outline, 2 px offset.
- Scope: no features, no Supabase calls yet (Phase 1).

## Review Focus

- Deep link to `/activities/does-not-matter/edit` renders its placeholder (dynamic routes work without data).
- 360 px viewport: no horizontal scroll, tab bar shows all five items, none clipped.
- Dark system preference with no stored theme choice renders dark tokens (no flash of light).
- `/body` is reachable by URL but is NOT a nav item (tab bar stays at five).
- Active nav highlighting on nested paths (`/activities/new` highlights Activities).

---

### Task 1: Scaffold project and tooling

**Files:**

- Create: project at repo root via `create-next-app` (`package.json`, `tsconfig.json`, `next.config.ts`, `src/app/...`), `.prettierrc`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`
- Test: `src/lib/smoke.test.ts`

**Interfaces:**

- Produces: npm scripts `dev`, `build`, `lint`, `typecheck`, `format:check`, `test` (vitest run), `test:e2e` (playwright).

- [ ] **Step 1: Scaffold.** Run `npx create-next-app@15 . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm` in `C:\Users\maxad\Desktop\Stride` (keep the existing `docs/` and `README.md`; accept merge if prompted). Check Tailwind major version installed; follow context7 docs for that version for all config below.
- [ ] **Step 2: Write failing smoke test** `src/lib/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test`; Expected: FAIL (no script yet).
- [ ] **Step 3: Add Vitest** (`vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`); `vitest.config.ts` with jsdom env, `@` alias, setup file `vitest.setup.ts` importing jest-dom; scripts `test`, `typecheck` (`tsc --noEmit`). Exclude `e2e/` from Vitest.
- [ ] **Step 4: Add Prettier** (`.prettierrc`, `format:check` script) and run `npx prettier --write .` once.
- [ ] **Step 5: Add Playwright** (`@playwright/test`), `playwright.config.ts` with `webServer: npm run build && npm run start` on port 3000, projects: chromium desktop and a 360x740 mobile viewport; `e2e/` dir; script `test:e2e`; install chromium.
- [ ] **Step 6: `.env.example`** listing the six variables from file 02 section 10 (values empty).
- [ ] **Step 7: Verify.** Run `npm run lint && npm run typecheck && npm test && npm run build`. Expected: all pass.
- [ ] **Step 8: Commit** (`git init` first if needed; add `.gitignore` entries for `.env*.local`, `playwright-report`, `test-results`): `chore: scaffold Next.js, Vitest, Playwright, Prettier`.

### Task 2: Design tokens, fonts, theming

**Files:**

- Modify: `src/app/globals.css`, `src/app/layout.tsx`, Tailwind config (or `@theme` block, per installed version)
- Create: `src/components/theme-provider.tsx`, `src/lib/tokens.ts`
- Test: `src/lib/tokens.test.ts`

**Interfaces:**

- Produces: CSS variables `--bg --surface --surface-2 --border --ink --muted --primary --primary-hover --on-primary --strength --ok --watch --problem` (light on `:root`, dark on `.dark`), Tailwind colour utilities of the same names (`bg-surface`, `text-muted`, ...), font utilities `font-heading` (Manrope) and `font-sans` (Inter); `tokens: Record<"light" | "dark", Record<TokenName, string>>` exported from `src/lib/tokens.ts`; `<ThemeProvider>` wrapping `next-themes` (`attribute="class"`, `defaultTheme="system"`, `enableSystem`).

- [ ] **Step 1: Failing test** `tokens.test.ts`: `tokens.light.primary === "#0B6E69"`, `tokens.dark.primary === "#4FC3BA"`, and a parse of `globals.css` asserts every token hex in `tokens` appears in the file (guards drift between TS and CSS).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** `tokens.ts` with all values from Global Constraints; define the CSS variables in `globals.css`; map to Tailwind; load Manrope (700, 800) and Inter (400, 500, 600) with `next/font/google` exposing CSS variables; set `body` to bg/ink/Inter, headings to Manrope; add `font-variant-numeric: tabular-nums` utility class `.tnum`; global focus-visible outline (3 px primary, 2 px offset); `@media (prefers-reduced-motion: reduce)` disables animation; add `suppressHydrationWarning` on `<html>`.
- [ ] **Step 4: Run test, expect PASS; `npm run build` passes.**
- [ ] **Step 5: Commit:** `feat: design tokens, fonts, light/dark theming`.

### Task 3: shadcn/ui base and nav config

**Files:**

- Create: `components.json`, `src/lib/utils.ts` (`cn`), `src/components/ui/button.tsx` (via shadcn), `src/lib/nav.ts`, `src/lib/routes.ts`
- Test: `src/lib/nav.test.ts`

**Interfaces:**

- Produces: `navItems: { href: string; label: string; icon: LucideIcon }[]` (five entries per Global Constraints); `isActive(pathname: string, href: string): boolean` (exact match for `/`, prefix match otherwise); `routes: string[]` listing every concrete placeholder path for tests: `/`, `/login`, `/import`, `/activities`, `/activities/new`, `/activities/sample`, `/activities/sample/edit`, `/compare`, `/trends`, `/settings`, `/body`.

- [ ] **Step 1: Failing test** `nav.test.ts`: `navItems.map(i => i.label)` equals `["Dashboard","Activities","Import","Trends","Settings"]`; `isActive("/activities/new", "/activities") === true`; `isActive("/activities", "/") === false`; `isActive("/", "/") === true`; `/body` matches none of the nav items.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Init shadcn** (`npx shadcn@latest init`, use CSS variables mapped to our tokens, do not overwrite `globals.css` tokens), add `button` (height 44 px, radius 10 px, variants primary/secondary/ghost/destructive per file 04 section 5); implement `nav.ts`.
- [ ] **Step 4: Run test, expect PASS.**
- [ ] **Step 5: Commit:** `feat: shadcn base, nav config`.

### Task 4: App shell and placeholder routes

**Files:**

- Create: `src/components/shell/sidebar.tsx`, `src/components/shell/tab-bar.tsx`, `src/components/shell/wordmark.tsx`, `src/components/shell/skip-link.tsx`, `src/components/placeholder-page.tsx`, `src/app/(app)/layout.tsx`, pages: `(app)/page.tsx`, `(app)/activities/page.tsx`, `(app)/activities/new/page.tsx`, `(app)/activities/[id]/page.tsx`, `(app)/activities/[id]/edit/page.tsx`, `(app)/import/page.tsx`, `(app)/compare/page.tsx`, `(app)/trends/page.tsx`, `(app)/settings/page.tsx`, `(app)/body/page.tsx`, `src/app/login/page.tsx`
- Test: `src/components/shell/shell.test.tsx`

**Interfaces:**

- Consumes: `navItems`, `isActive` (Task 3), tokens (Task 2).
- Produces: `<PlaceholderPage title: string; description?: string>` (H1 in Manrope + one-line "Coming in a later phase"); `<Sidebar />` (visible at >=1024 px; icons-only 72 px at 640-1023; hidden on phone), `<TabBar />` (visible <640 px, 64 px high plus `env(safe-area-inset-bottom)` padding); both use `usePathname` and mark the active link with `aria-current="page"`.

- [ ] **Step 1: Failing test** `shell.test.tsx` (mock `next/navigation` `usePathname`): rendering `<TabBar />` with pathname `/activities/new` shows exactly 5 links, the Activities link has `aria-current="page"`, others do not; `<Sidebar />` renders the five labels and the wordmark text "Stride"; neither contains a link to `/body`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** components and the `(app)` layout (skip-to-content link targeting `<main id="main">`, sidebar + main with `max-w-[1120px]`, tab bar, bottom padding on phone so content clears the tab bar). Login page: centred card, wordmark, placeholder text, no shell. Each page renders `<PlaceholderPage>` with its title; dynamic pages read `params` (awaited, Next 15) and show the id. Nav links at least 44x44 px.
- [ ] **Step 4: Run tests, expect PASS; `npm run build` passes.**
- [ ] **Step 5: Manual check** with `npm run dev` at 360 px, 800 px and 1280 px, in light and dark: shell switches layout, colours match tokens. (Use the `run` skill or Playwright MCP screenshots.)
- [ ] **Step 6: Commit:** `feat: app shell and placeholder routes`.

### Task 5: End-to-end smoke tests

**Files:**

- Create: `e2e/shell.spec.ts`

- [ ] **Step 1: Write failing spec** `e2e/shell.spec.ts` covering the Review Focus items: (a) every path in `routes` returns 200 and shows an H1 (`/login` excluded from shell assertions); (b) at 360x740 the tab bar shows five links, `document.documentElement.scrollWidth <= 360`, no sidebar visible; (c) at 1280x800 the sidebar shows five links and no tab bar; (d) with `colorScheme: "dark"` emulation `getComputedStyle(body).backgroundColor` is `rgb(16, 20, 24)`, and in light it is `rgb(246, 244, 239)`; (e) `/body` page loads but neither nav shows a Body link.
- [ ] **Step 2: Run** `npm run test:e2e`; fix any real failures in components (not in the spec).
- [ ] **Step 3: Expected:** all specs pass on both projects.
- [ ] **Step 4: Commit:** `test: e2e smoke for shell and routes`.

### Task 6: CI and deployment scaffolding

**Files:**

- Create: `.github/workflows/ci.yml`, `supabase/config.toml` (via `npx supabase init`), `README.md` section "Running locally"
- Modify: `package.json` (add `"audit": "npm audit --audit-level=high"`)

- [ ] **Step 1: Write `ci.yml`**: on push and PR, Node 20, `npm ci`, then steps `lint`, `typecheck`, `format:check`, `test`, `build`, `npm run audit`; a second job installs Playwright chromium and runs `test:e2e`.
- [ ] **Step 2: Run each script locally** in the same order; Expected: all pass.
- [ ] **Step 3: `npx supabase init`** (local config only; migrations come in Phase 1). Do not commit secrets.
- [ ] **Step 4: Add the "Running locally" README section** (install, env, dev, test commands). Keep short.
- [ ] **Step 5: Commit:** `ci: GitHub Actions, Supabase local init, README`.
- [ ] **Step 6: Owner actions (cannot be automated here):** create GitHub repo and push; connect Vercel project; create Supabase projects `stride-local` (CLI), preview and `stride-prod` in the Frankfurt region. Then confirm CI green and the Vercel preview shows the shell with five nav items in both themes.

## Self-review notes

- Spec coverage: Phase 0 tasks (repo, stack, lint/format, Vitest/Playwright, CI, Vercel/Supabase, tokens, fonts, shell, placeholders) map to Tasks 1-6. Acceptance checks: build (Task 1/4), CI green (Task 6), five nav items + themes (Tasks 4/5/6).
- Placeholder routes cover every route in file 03 section 2, plus `/login`.
