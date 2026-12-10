# 04 Design Brief: Stride

## 1. Brand personality and tone

**Personality:** a calm, honest running coach with a notebook. Practical, precise, encouraging, never preachy. Not a social network, not a gadget dashboard.

**Name and logo:** "Stride". Logo is a simple wordmark in the heading font, with a small teal dot after "Stride" (the dot is the only graphic). App icon: teal rounded square with a white "S" in the heading font.

**Voice rules**

- Say what happened, then what to do. Example: "You slowed 9% in the second half. Start 10–15 s/km slower next time."
- Lead with strengths before problems; be specific, never generic ("good job").
- Plain words; no jargon without a short explanation ("aerobic drift: your heart rate rose while your pace stayed the same").
- No medical claims, no shaming, no exclamation marks except for personal bests.

## 2. Colour (light theme default, dark theme provided)

| Token           | Light   | Dark    | Use                                         |
| --------------- | ------- | ------- | ------------------------------------------- |
| `bg`            | #F6F4EF | #101418 | Page background                             |
| `surface`       | #FFFFFF | #181D23 | Cards, panels, inputs                       |
| `surface-2`     | #EEEBE3 | #212830 | Table stripes, subtle blocks                |
| `border`        | #E3DFD5 | #2D353F | Dividers, card borders                      |
| `ink`           | #16191D | #F1F3F5 | Main text                                   |
| `muted`         | #5B6470 | #A3ACB7 | Secondary text, labels                      |
| `primary`       | #0B6E69 | #4FC3BA | Buttons, links, active nav, chart main line |
| `primary-hover` | #09564F | #7AD6CE | Hover and pressed                           |
| `on-primary`    | #FFFFFF | #0B1F1E | Text on primary                             |
| `strength`      | #2F7D4F | #6CC48F | "Strength" findings                         |
| `ok`            | #2A5DA8 | #7FA9E6 | "OK" and info                               |
| `watch`         | #B26A00 | #E5A650 | "Watch" findings                            |
| `problem`       | #B3261E | #F2877F | "Problem" findings, destructive actions     |

Rules

- Primary colour is used for one main action per screen. Secondary actions are outlined with `ink` text.
- Each finding kind pairs its colour with an icon and a text label (check, info, alert-triangle, alert-octagon); colour is never the only signal.
- Finding cards have a 4 px left border in the kind colour, a 10 percent tint of that colour as background, and `ink` text.
- Heart-rate zones: Z1 #9AA5B1, Z2 #3C8DBC, Z3 #3E9B6B, Z4 #E0A21B, Z5 #C8442E, always labelled "Z1" to "Z5" with bpm ranges.
- Map route line: pace mode runs from slow (#2A5DA8) to fast (#C8442E) in a 5-step ramp; heart-rate mode uses the five zone colours; default line is `primary` at 4 px with a 2 px white casing.
- Text contrast at least 4.5:1, large text and UI parts at least 3:1.

## 3. Typography

- **Headings:** Manrope (self-hosted through `next/font`), weights 700 and 800.
- **Body and UI:** Inter, weights 400, 500, 600.
- **Numbers:** Inter with `font-variant-numeric: tabular-nums` everywhere pace, time and distance appear, so columns align.
- Scale (px, desktop / mobile): Display stat 40 / 32 (Manrope 800); H1 28 / 24; H2 22 / 20; H3 18 / 17; Body 16 / 16; Small 14 / 14; Caption 12 / 12 (only for chart axes and legends).
- Line height 1.5 for body, 1.2 for headings and stats.
- Pace format `5:42 /km`; time `1:02:15` or `42:10`; distance `8.43 km` (two decimals); heart rate `152 bpm`; cadence `168 spm`.

## 4. Spacing and layout

- 4 px base unit; common steps 4, 8, 12, 16, 24, 32, 48.
- Desktop: left sidebar 240 px, content max width 1120 px, 12-column grid, 24 px gutters. Tablet: sidebar collapses to icons (72 px). Phone: single column, 16 px side margins, bottom tab bar (64 px, safe-area aware).
- Cards: `surface`, 1 px `border`, radius 12 px, padding 16 px (phone) / 24 px (desktop), no heavy shadows (only `0 1px 2px rgba(0,0,0,0.06)`).
- Section spacing 32 px between cards on desktop, 24 px on phone.

## 5. Components

- **Buttons:** height 44 px, radius 10 px, 16 px horizontal padding, label Inter 600 16 px. Primary (fill `primary`), secondary (1 px border `border`, `surface` fill), ghost (text only), destructive (fill `problem`, used only in confirm dialogs). Disabled at 50 percent opacity with `not-allowed` cursor. Focus: 3 px outline in `primary` with 2 px offset.
- **Inputs:** height 44 px, radius 10 px, 1 px `border`, label above (14 px, 600), helper text below in `muted`, error text in `problem` with an icon. Number fields use `inputmode="decimal"`.
- **Stat tile:** label (Small, `muted`) over value (Display stat) and unit (Small); optional delta line with arrow icon and text ("12 s/km faster"), coloured `strength` or `watch`.
- **Finding card:** icon, kind label, title (H3), one-sentence explanation, evidence row (small pills such as "2nd half −9%"), suggestion line starting "Try:".
- **Verdict badge:** pill, 28 px tall: Strong run (`strength`), Solid run (`ok`), Needs attention (`watch`), Not enough data (`muted`). Icon and text always shown.
- **Tables:** `surface` rows with `surface-2` stripes, 48 px row height, sticky header, numeric columns right-aligned. Fastest split row is marked with a "Fastest" text tag.
- **Charts:** line width 2 px, no gradients or 3D, gridlines `border`, axis text Caption `muted`, zone bands at 12 percent opacity, one shared hover cursor across all charts of a run. Run/walk activities shade walking segments with `surface-2` behind the lines and explain the shading in the legend. Tooltip: `surface` card with value and unit.
- **Map:** MapLibre with a light MapTiler basemap ("Streets light") in light mode and a dark basemap in dark mode; controls bottom right; attribution always visible; height 320 px on phone, 440 px on desktop.
- **Navigation:** active item has `primary` icon and label with a 3 px indicator (sidebar: left; tab bar: top). Icons from Lucide, 24 px, 1.75 px stroke.
- **Toasts:** bottom centre on phone, bottom right on desktop; 4 s; success uses `strength`, error uses `problem`; also announced via `aria-live`.
- **Dialogs:** centred card on desktop, bottom sheet on phone; focus trapped; Esc closes.
- **Empty states:** simple line icon, one sentence, one primary button.
- **Skeletons:** `surface-2` blocks with a 1.2 s subtle pulse; disabled when reduced motion is on.

## 6. Imagery and iconography

- No stock photography. The only imagery is maps, charts and route thumbnails.
- Route thumbnail: 96 × 64 px (list) rendered from the simplified route as an SVG polyline in `primary` on `surface-2`.
- Icons: Lucide only.

## 7. Responsive behaviour

- Breakpoints: 360 (min), 640, 1024, 1280.
- Phone: stat tiles in a 2-column grid; map above coaching panel; charts one per row; tables scroll horizontally with the first column sticky.
- Desktop: activity detail uses two columns, map and charts left (8 columns), coaching and comparison right (4 columns, sticky).
- Dashboard: cards stack on phone, 3-column on desktop.

## 8. Accessibility targets

- WCAG 2.2 AA; contrast as in section 2.
- Tap targets 44 × 44 px minimum.
- Visible focus on every interactive element; logical tab order; skip-to-content link.
- Respect `prefers-reduced-motion` and `prefers-color-scheme` (with a manual theme toggle in Settings: System, Light, Dark).
- Charts: each has an accessible name and a hidden text summary ("Pace ranged from 5:10 to 6:05 per km; slowest in km 7"). Map has a text alternative: start, finish, distance.
- Form errors are announced and linked with `aria-describedby`.

## 9. Per-page consistency notes

- **Login:** centred card, logo above, nothing else.
- **Dashboard, Trends:** same card style, same chart style; stats always use stat tiles.
- **Activities:** rows identical in layout to the Dashboard last-run card.
- **Activity detail:** finding cards look identical here, on Trends, and in the AI summary block context; AI text is labelled "AI-written summary from your numbers" with a small sparkle icon and sits in a `surface-2` block so it is distinct from rules-based findings.
- **Import:** results list uses the same status icons as findings (check for imported, info for duplicate, alert for failed).
- **Forms (Add run, Edit, Settings):** same input and button specs; Save is always the single primary button bottom right (desktop) or full width (phone).
- Units, number formats and date format (`Sat 7 Nov 2026, 18:35`) are identical everywhere.
