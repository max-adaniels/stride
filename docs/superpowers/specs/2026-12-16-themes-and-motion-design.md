# Themes and motion redesign: design

Date: 2026-12-16. Status: approved in conversation ("both": every theme is a full personality with its own colours, type, shapes and motion).

## Intent

Stride should feel exciting to open after a run, not like a spreadsheet. The owner asked for a redesign of the whole app, several themes with a picker, and "something insane with crazy transitions". This replaces the "calm, honest coach" visual direction in `docs/04-design-brief.md`. The coaching voice in the copy stays as it is.

## Goals

- Five themes, each a full personality: colours, heading font, shapes (corner radius, border weight, shadow) and its own page-change motion.
- A theme picker in Settings that shows each theme as a live preview, plus a quick switch at the bottom of the sidebar (tablet and desktop).
- Big, deliberate motion: themed page transitions, a circle reveal when the theme changes, activity cards that grow into the activity page, and race-clock count-ups on key numbers.
- The chosen theme is saved to the profile and follows the person across devices, as it does today.
- A premium feel on every screen: shared micro-interactions, page-specific entrances, animated charts and maps, and polished type, spacing and depth (see "Premium motion and polish across the whole app").

## Non-goals

- No new pages, features or data. Copy stays, except the Settings theme control. Page layouts are polished (type, spacing, depth) but keep the same sections in the same order.
- No change to charts' library, map provider or the coaching text.
- No new animation library (no GSAP, no Framer Motion). Motion uses React's `ViewTransition`, the browser View Transitions API and CSS.

## Anti-goals (failure even if it works)

- Data becomes hard to read: any text below 4.5:1 contrast, or numbers that are only readable after an animation ends.
- Motion for people who asked for none: with Reduce Motion on, every transition is an instant cut.
- Navigation feels slow: no page transition may delay showing the new page by more than 500 ms.
- Browsers without View Transitions break: they must get instant, working navigation.

## The themes

Stored values (profile `theme` column): `system`, `light`, `dark` (all three are Calm), `track`, `night`, `race`, `trail`. Existing rows need no data change.

Palettes below are contrast-checked: body text, muted text and all four finding colours reach 4.5:1 on `bg`, `surface` and `surface-2`; `primary` reaches 3:1 on `bg` and `surface`; `on-primary` reaches 4.5:1 on `primary`.

| Token         | Calm (light / dark) | Track   | Night run | Race day | Trail   |
| ------------- | ------------------- | ------- | --------- | -------- | ------- |
| mode          | light / dark        | dark    | dark      | light    | light   |
| bg            | today's values      | #2A120D | #0B1426   | #F4F4F1  | #E7E9E1 |
| surface       | today's values      | #3A1B14 | #111D33   | #FFFFFF  | #F6F7F2 |
| surface-2     | today's values      | #4A241B | #18263F   | #ECECE8  | #DCE0D3 |
| border        | today's values      | #6B3628 | #263756   | #000000  | #B9C0AE |
| ink           | today's values      | #FFF4EE | #EEF2FA   | #000000  | #1C2419 |
| muted         | today's values      | #E0B9AA | #9AA8C2   | #4A4A4A  | #4E5A48 |
| primary       | today's values      | #F6E7DA | #FF7A1A   | #C8201A  | #3E6B2F |
| primary-hover | today's values      | #FFFFFF | #FF9A4D   | #A01914  | #2F5323 |
| on-primary    | today's values      | #2A120D | #1A0B00   | #FFFFFF  | #FFFFFF |
| strength      | today's values      | #7FD39C | #6CC48F   | #2A6F45  | #2F6B3F |
| ok            | today's values      | #9DBDF0 | #7FA9E6   | #2A5DA8  | #2A5DA8 |
| watch         | today's values      | #F2B65E | #E5A650   | #8F5300  | #8F5300 |
| problem       | today's values      | #FF9A8F | #F2877F   | #B3261E  | #A8261E |

Personality per theme:

|                              | Calm                      | Track                                                                                     | Night run                                                                                 | Race day                                                                                   | Trail                                       |
| ---------------------------- | ------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Idea                         | today's look              | rubber track, chalk lane lines                                                            | midnight, safety orange, reflective silver                                                | paper race bib, timing-chip red                                                            | moss, granite, wet earth                    |
| Heading font                 | Manrope 700/800           | Archivo expanded (wdth 125) 800                                                           | Manrope 800, letter-spacing 0.02em                                                        | Archivo condensed (wdth 62) 900                                                            | Manrope 700                                 |
| Big numbers                  | Manrope 800               | Archivo expanded 800                                                                      | Manrope 800                                                                               | Archivo condensed 900, 1.5x size                                                           | Manrope 700                                 |
| Card radius / control radius | 12 / 10 px                | 4 / 999 px (pill controls, like lane markers)                                             | 16 / 10 px                                                                                | 2 / 2 px                                                                                   | 20 / 14 px                                  |
| Card border                  | 1 px border               | 2 px dashed border (lane line)                                                            | 1 px border, inner 1 px silver highlight on top edge                                      | 2 px solid black                                                                           | 1 px border                                 |
| Shadow                       | today's                   | none                                                                                      | 0 0 0 1px border, soft glow of primary at 12% on hover                                    | 4 px 4 px 0 black offset                                                                   | 0 2px 8px of ink at 8%                      |
| Page change                  | 200 ms fade and 8 px rise | lane sweep: old page slides out left, new slides in from right with a slight skew, 420 ms | headlamp: new page revealed by a circle growing from the nav item that was tapped, 450 ms | finish tape: a red bar sweeps left to right and the new page is revealed behind it, 380 ms | soft rise with a 4 px blur clearing, 350 ms |

Body text and UI stay Inter in every theme, at today's size and line height, with `tabular-nums` on numbers as today.

## Motion

1. **Page changes.** React 19.3's `ViewTransition` (exported by the installed `react`) with Next's `experimental.viewTransition` flag. The app content area is wrapped once in the `(app)` layout; the sidebar and tab bar stay still. Each theme's page-change animation is plain CSS on `::view-transition-old(page)` and `::view-transition-new(page)` scoped by `html[data-theme=...]`.
2. **Theme change.** `document.startViewTransition` around the theme switch, with a circle `clip-path` growing from the point that was clicked or tapped over 600 ms. A `data-vt="theme"` attribute on `<html>` during the switch keeps the page-change rules from applying.
3. **Shared element.** An activity's row in the Activities list and the dashboard's last-run card share a `ViewTransition name` with the title block of that activity's page, so the card grows into the page header.
4. **Race-clock numbers.** Distance, time and pace on the dashboard and on an activity's summary count up from zero over 700 ms when the page opens. Screen readers get the final value straight away (visually hidden text); the animated digits are `aria-hidden`.
5. **Reduced motion.** With `prefers-reduced-motion: reduce`, view-transition pseudo-elements get `animation: none`, `startViewTransition` is skipped, and numbers render at their final value. The existing global rule stays.
6. **No support.** Where `document.startViewTransition` is missing, the theme switches instantly and pages change instantly.

## Premium motion and polish across the whole app

The owner's words: "everything must be improved upon with more transitions to add a premium feel, not just theme picker". Every screen gets the same care, not only Settings. One motion system (tokens below) is used everywhere so it feels like one product.

**Motion tokens** (CSS custom properties, overridable per theme): `--ease-out` (cubic-bezier(0.16, 1, 0.3, 1)), `--ease-spring` (a `linear()` spring with a small overshoot), `--dur-fast` 120 ms (press, hover), `--dur-base` 220 ms (open, close, state change), `--dur-slow` 450 ms (page, reveal). Exits are about 30% faster than entrances. Only `transform`, `opacity`, `clip-path` and `filter` are animated, never width, height or layout properties (except the disclosure height below, done with `interpolate-size` / `grid-template-rows`).

**Everywhere (shared components)**

- Buttons: press scales to 0.97 with `--ease-spring`; primary buttons get a light sheen that sweeps across on hover (pointer devices only); a pending button swaps its label for a small spinner with a crossfade, keeping its width.
- Cards and list rows: lift 2 px and strengthen the theme's shadow or border on hover (pointer devices only); press settles back down.
- Inputs and selects: the focus ring grows in from the border over `--dur-fast`; error text slides down and fades in under its field.
- Navigation: the sidebar's active marker and the tab bar's active bar slide to the new item (a shared `view-transition-name` or a CSS anchor, so it moves rather than jumps); icons get a small spring bounce when chosen.
- Loading pages (the six `loading.tsx` files): skeletons shimmer in the theme's surface colours and hand over to the real page with a crossfade, so content never pops in.
- Errors and not-found pages: the message rises in with a short stagger.
- Saved, deleted and imported confirmations: slide and fade in, then settle; any "Saved" text that disappears fades out rather than vanishing.

**Page by page**

- **Dashboard:** one orchestrated entrance per visit: the week's big number counts up, the stat tiles follow in a 40 ms stagger, the streak flame grows to its size with a slow flicker loop (stops under reduced motion), and the last-run card's route thumbnail draws its line from start to finish.
- **Activities list:** rows enter in a short stagger on first load (first 12 rows only); filtering crossfades the list; each row's route thumbnail draws on hover; a row grows into the activity page (shared element, above).
- **Activity page:** summary numbers count up; the route on the map draws from start to finish over 1.2 s, then the start and finish markers pop in; charts draw left to right (Recharts animation on, 600 ms, `--ease-out`) and the chart hover line follows the pointer smoothly; collapsible tables open with a height animation and a rotating chevron; coaching findings reveal one after another as they scroll into view, each with its colour bar sweeping down first; the zone bar fills from left.
- **Trends and Compare:** lines and bars draw in on first view and morph between ranges when the range changes; the overlay chart crossfades between compared runs.
- **Import:** the drop area breathes on drag-over; each file gets a progress bar that fills smoothly, then flips to a check mark; the finished count ticks up.
- **Body log:** new entries slide into the list; the chart extends to the new point.
- **Settings:** sections reveal in a stagger; the theme picker cards tilt slightly toward the pointer and the chosen card's ring springs into place; privacy-zone map circles grow from their centre.
- **Sign-in, register, forgot and reset password:** the card rises in over a slow, drifting background in the theme's colours (a CSS gradient mesh, paused under reduced motion); switching between sign in and register morphs the card instead of replacing it.

**Visual polish (not just motion)**

- A tighter type scale with the theme's display font on page titles and big numbers, and clear hierarchy: one big number per screen.
- Depth: surfaces get the theme's border and shadow rules consistently; no flat, borderless blocks next to bordered ones.
- Spacing on the 4 px grid, checked on each page; consistent card padding (16 px phone, 24 px desktop).
- Icons stay Lucide at one stroke width; no emoji.

**Budgets:** no animation blocks input; staggered entrances finish within 600 ms; looping motion only on the streak flame and the auth background, both paused when the tab is hidden and under reduced motion; no layout shift from any animation (CLS stays under 0.1).

## Theme picker

- **Settings:** the Theme select becomes a radio group named `theme` with one card per theme. Each card is a small live preview (wordmark, a stat in the theme's number font, a primary button, a finding chip) rendered with that theme's tokens by putting `data-theme` on the card itself. Calm's card has an Auto / Light / Dark choice underneath. The form still submits `theme`, so the existing save action keeps working. Choosing a card previews it on the whole page at once; Save keeps it, as today.
- **Quick switch:** a button at the bottom of the sidebar (tablet and desktop) opens a small menu of the five themes. Choosing one switches immediately and saves it to the profile through a new `saveTheme` server action. Phones use Settings (the tab bar already has five items).
- Keyboard: arrow keys move through the radio cards; the menu follows the menu-button pattern (Escape closes, focus returns to the button).

## Technical shape

- `src/lib/themes.ts` is the one list of themes: id, label, short description, mode (light or dark), status-bar colour. The zod enum in `src/lib/profile.ts`, the picker, the maps and the status-bar colour all read it.
- `next-themes` switches from `attribute="class"` to `attribute="data-theme"` with the full theme list; `enableSystem` stays so `system` resolves to `light` or `dark`. Nothing in the code uses Tailwind's `dark:` variant today.
- `globals.css` gets one block per theme (`[data-theme="track"] { ... }`) with colour, font, radius, border, shadow and motion tokens. Tailwind gets `rounded-card`, `rounded-control`, `border-card`, `shadow-card` and `font-display` utilities from `@theme inline`, and the 46 files with fixed radii move to them.
- Maps (`route-map.tsx`, `zone-map.tsx`) pick their light or dark style from the theme's mode instead of `resolvedTheme === "dark"`.
- The phone status-bar colour: the two `theme-color` meta tags stay (the install e2e checks there are two); a small client component sets both to the active theme's status-bar colour, or puts the originals back for `system`.
- A database migration widens the `profiles.theme` check to the seven values. It is applied to production by hand after merge.
- Fonts: one new self-hosted file, Archivo variable (weight and width axes, OFL), in `src/app/fonts/` next to Inter and Manrope. Downloading it needs the owner's yes.

## Approaches considered

1. **Full personalities through CSS tokens plus native View Transitions (chosen).** Every theme difference lives in CSS custom properties and per-theme CSS; motion is React `ViewTransition` plus CSS. No new dependency, works in Safari on iPhone, Firefox and Chrome, falls back to instant cuts. Cost: careful CSS per theme and one sweep of hardcoded radii.
2. **Colours only.** A token swap per theme and one shared transition. Cheapest, but the owner chose full personalities.
3. **Animation library (GSAP or Framer Motion).** More choreography control, but adds bundle weight and a second motion system next to the browser's own, and fights the App Router's navigation.

## Testing

- Unit: the theme list matches the zod enum and the migration's values; mode lookup; the picker (radio group, keyboard, axe clean, Calm's Auto / Light / Dark); the quick switch menu; the count-up (final value for screen readers, instant under reduced motion); theme switching falls back when `startViewTransition` is missing.
- Contrast: a unit test reads `globals.css`, takes each theme block and checks the pairs listed under "The themes" against 4.5:1 and 3:1.
- pgTAP: the `theme` check accepts `race` and rejects an unknown value.
- e2e: choosing a theme in the quick switch sets `data-theme` on `<html>` and survives a reload; the install test still sees two `theme-color` tags.
- Reduced motion: an e2e run with `reducedMotion: "reduce"` checks that a page change and a theme change finish with no running animations (`document.getAnimations()` is empty) and that numbers show their final values at once.
- Visual check: screenshots of Dashboard, Activity, Settings and Sign in in all five themes, reviewed in Firefox first (the owner's browser), then Safari on iPhone with a checklist.

## Left to the builder

- Exact easing curves and keyframes within the durations above.
- The live preview card's exact contents, as long as it shows the theme's colours, number font and shapes.
- How the finish-tape bar is drawn (pseudo-element on the view-transition group is fine).

## Docs

`docs/04-design-brief.md` sections 2 to 4 are rewritten to describe the themes, and a short "Motion" section is added.
