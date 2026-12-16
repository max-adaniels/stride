# 03 App Flow: Stride

## 1. Navigation map

```mermaid
flowchart TD
  L["/login Sign in"] --> D["/ Dashboard"]
  D --> A["/activities Activities"]
  D --> I["/import Import"]
  D --> T["/trends Trends"]
  D --> S["/settings Settings"]
  S --> B["/body Body"]
  B --> S
  D --> AD["/activities/[id] Activity detail"]
  A --> AD
  A --> N["/activities/new Add run"]
  A --> I
  I --> AD
  I --> A
  N --> AD
  AD --> E["/activities/[id]/edit Edit activity"]
  AD --> C["/compare Compare"]
  E --> AD
  C --> AD
  T --> AD
  S --> I
```

Global navigation: bottom tab bar on phones (Dashboard, Activities, Import, Trends, Settings); left sidebar on desktop with the same five items. "Add run" is a button on Activities and Import.

All pages except `/login` require the Owner role; Visitors are redirected to `/login`.

## 2. Pages

### /login: Sign in

- **Purpose:** Enter the app. **Who:** Visitor. **Features:** F1.
- **Elements:** app name, email and password fields, "Sign in" button, "Forgot password?" and "Create an account" links.
- **Actions:** Sign in → Dashboard. A signed-in user who opens /login goes to the Dashboard.
- **States:** empty; signing in (button disabled with spinner); wrong email or password ("Email or password is wrong."); unconfirmed account (message plus "Resend confirmation email"); expired email link; rate-limited.

### /register: Create an account

- **Elements:** email, password, confirm password, "Create account" button, link back to sign in.
- **Actions:** Submit → "Check your email" (confirmation link sent); the emailed link → /auth/confirm → Dashboard.
- **States:** field errors (invalid email, password under 8 characters, passwords don't match); sent; rate-limited.

### /forgot-password and /reset-password

- **Forgot:** email field, "Send reset link" → "If an account exists for that email, we sent a link."
- **Reset:** reached only from the emailed link (via /auth/confirm); new password and confirm, "Save password" → Dashboard.

### / Dashboard

- **Purpose:** Quick read of where the owner stands. **Who:** Owner. **Features:** F11, F9 (last-run finding), F10 (personal bests), F18.
- **Elements:** week summary cards (distance, time, runs, vs last week); last-run card (name, route thumbnail, stats, verdict, top finding); 8-week distance bar chart; personal bests strip; "Import runs" button.
- **Actions:** last-run card → Activity detail; "Import runs" → Import; bars → Trends.
- **States:** empty (no activities: welcome message and Import button); loading (skeleton cards); error (retry button); offline (banner, shows saved data).

### /import: Import

- **Purpose:** Bring runs in. **Who:** Owner. **Features:** F3, F4, F5 (link), F18.
- **Elements:** three method tabs: "From my watch (USB)", "From Garmin Connect (zip)", "Single files"; drop zone; "Choose watch folder" button (Chromium desktop only); how-to steps for each method; "Add a run manually" link; results list for the current batch (per file: imported / duplicate / failed + reason); progress bar with Cancel; summary counts; after the first import of a file with profile data, a card "Your watch says: maximum heart rate X, resting Y, weight Z, height H" with Use and Not now buttons (F2, F19).
- **Actions:** choose or drop files → import starts; after finishing "View imported runs" → Activities (filtered to this import) and, if exactly one run was imported, directly to its Activity detail; "Add a run manually" → Add run.
- **States:** idle; reading (progress); done (summary); partial failure (failed rows expandable with reason); unsupported browser for folder picker (message plus fallback); offline (import disabled with explanation).

### /activities: Activities

- **Purpose:** Browse history. **Who:** Owner. **Features:** F6, F14 (bulk none in v1).
- **Elements:** search box; filters (date range, run type, distance, source); activity rows (thumbnail, name, date, distance, time, pace, average heart rate, verdict badge); "Add run" and "Import" buttons; "Load more".
- **Actions:** row → Activity detail; Add run → `/activities/new`; Import → `/import`.
- **States:** empty (no activities → Import); no results for filters (clear filters); loading; error.

### /activities/new: Add run

- **Purpose:** Manual entry. **Who:** Owner. **Features:** F5.
- **Elements:** form: date/time, distance, duration, average heart rate, max heart rate, cadence, ascent, run type, perceived effort, notes; Save, Cancel.
- **Actions:** Save → Activity detail of the new run; Cancel → Activities.
- **States:** validation errors inline (distance > 0, duration > 0, date not in future); saving; saved; server error (form data kept).

### /activities/[id]: Activity detail

- **Purpose:** Understand one run. **Who:** Owner. **Features:** F7, F8, F9, F10, F13, F14, F15.
- **Elements, top to bottom:** header (name, date, run type, verdict, Edit button, overflow menu with Delete); headline stats; route map with pace/heart-rate colour toggle and privacy reveal toggle; coaching panel with three groups ("What went well", "What to improve", "Worth knowing") and "Not assessed" line; AI summary block with "Write my summary" button (only when enabled in Settings); comparison panel ("vs most recent similar run", "vs best", "vs last 5 average", personal bests); charts (pace, heart rate with zone bands, elevation, cadence); heart-rate zone bar; run/walk segments table (only for run/walk activities); splits table; laps table.
- **Actions:** Edit → `/activities/[id]/edit`; "Compare with…" → `/compare?a=[id]` (picker) ; comparison row → `/compare?a=[id]&b=[other]`; Delete → confirm dialog → Activities; chart hover ↔ map marker.
- **States:** loading (skeleton, then map and charts); no GPS (map replaced with "No route recorded"); manual activity (no map, charts, splits); not enough similar runs (explains how many more are needed); AI disabled (hint to enable in Settings); AI error (retry); not found (message and link to Activities).

### /activities/[id]/edit: Edit activity

- **Purpose:** Change metadata. **Who:** Owner. **Features:** F14.
- **Elements:** name, run type, perceived effort, notes; for manual activities also the F5 fields; Save, Cancel; note that changing run type re-runs the analysis.
- **Actions:** Save → Activity detail; Cancel → Activity detail.
- **States:** validation; saving; saved with "Analysis updated".

### /compare: Compare

- **Purpose:** Side-by-side look at two runs. **Who:** Owner. **Features:** F10.
- **Elements:** two activity pickers (query params `a`, `b`; suggestions are similar runs); delta table (time, pace, heart rate, efficiency, cadence); split-by-split overlay chart; written summary stating whether the difference is meaningful or noise; links to both runs.
- **Actions:** change either run; run name → Activity detail.
- **States:** nothing selected (instructions plus suggestions); one selected; no similar runs (message); different sports (warning).

### /trends: Trends

- **Purpose:** Review training over time. **Who:** Owner. **Features:** F12, F9 (period rules), F13 (period summary).
- **Elements:** range selector (4 weeks, 12 weeks, 1 year, all); charts (weekly distance, average pace, average heart rate, time in zones, efficiency, runs per week) with an optional "show weight" overlay on the weekly distance chart (F19, link to Body if no entries); "What's working" and "What to change" panels with evidence; AI summary block (if enabled); personal bests table.
- **Actions:** chart bar/point → list of that week's runs (inline); run → Activity detail.
- **States:** under 4 weeks of data (shows how much more is needed, charts still show); empty; loading; error.

### /settings: Settings

- **Purpose:** Profile and preferences. **Who:** Owner. **Features:** F2, F13, F14, F15, F18.
- **Elements:** profile (birth year, max HR, resting HR with "estimated" or "observed" labels and zone method select (Match my watch, default; or Heart-rate reserve) and computed zone table); link "Body and personal details" → `/body`; units; time zone; AI summaries toggle; privacy zones (list, add on map, delete); data (Export my data, Delete everything); install-app hint; sign out.
- **Actions:** Save → toast and background re-analysis progress; Export → downloads zip; Delete everything → type DELETE → returns to Login; Sign out → Login; "Import" link → Import.
- **States:** saving; re-analysis running (progress); export preparing; delete confirmation; error.

### /body: Body

- **Purpose:** Personal details and body measurement log. **Who:** Owner. **Features:** F19, F2 (resting heart rate hand-off).
- **Elements:** details card (height, sex optional) with Save; "Add measurement" form (date, weight, body-fat percentage optional, resting heart rate optional, note); weight chart with 7-day average, range selector (4 weeks, 12 weeks, 1 year, all), latest value and change over range; entries table with edit and delete; suggestion card "Use 52 bpm as your resting heart rate?" when a newer reading differs from Settings; also offers weight and height found in imported watch files as a suggested entry.
- **Actions:** Add or edit entry → saves and updates the chart; accept resting heart rate suggestion → writes to Settings value; link back to Settings.
- **States:** empty (one sentence and the Add measurement form); loading; validation errors (weight 30 to 300 kg, body fat 3 to 60 percent, resting heart rate 30 to 100, date not in the future, one entry per date shows "You already have an entry for this date, edit it instead"); saved; error.
- **Navigation:** reached from Settings ("Body and personal details") and from the Trends weight overlay link. It is not a main navigation item, so the phone tab bar keeps five items.

## 3. Features without a page yet

F16 (race goal mode) and F17 (automatic Garmin sync) are "later". When built, F16 adds a goal section to Settings and Dashboard; F17 adds a connection section to Import.

## 4. Main journeys

**J1 First-time setup (F1, F2)**

1. Open the site → `/login`.
2. Enter email, request link, open the link in email.
3. Land on Dashboard (empty state).
4. Open Settings, enter birth year, max and resting heart rate if known; save.
5. Go to Import.

**J2 Import after a run, with the watch plugged in (F3)**

1. Plug the watch into the computer by USB.
2. Open Import → "From my watch (USB)".
3. Click "Choose watch folder", select `GARMIN/Activity`.
4. The app imports only new files and shows results.
5. Click the imported run to see the analysis (Activity detail).

**J3 Import full Garmin history (F4)**

1. On Import, open "From Garmin Connect (zip)" and follow the steps to request the data export.
2. When Garmin's email arrives, download the zip.
3. Drop it on the Import page; watch the progress bar.
4. Review the summary (imported, duplicates, failures); open Activities.

**J4 Log a run without a file (F5)**

1. Activities → Add run.
2. Fill date, distance, duration and optional fields; save.
3. See the Activity detail with whatever analysis the data allows.

**J5 Review a run (F7, F8, F9, F13)**

1. Open the run from the Dashboard or Activities.
2. Read the verdict, map, and "What went well" / "What to improve".
3. Hover the pace chart to see where on the map the pace dropped.
4. Optionally press "Write my summary".

**J6 See if I'm improving (F10, F12)**

1. On a run, read the comparison panel; open a comparison row to reach Compare.
2. Open Trends, choose 12 weeks, read "What's working" and "What to change".

**J7 Hide home on the map (F15)**

1. Settings → Privacy zones → Add zone, click home on the map, set radius 300 m, save.
2. Open any run; the route begins at the zone edge.

**J8 Log weight (F19)**

1. Settings → "Body and personal details" → Body.
2. Enter height once; add today's weight (and resting heart rate if known); save.
3. See the weight chart update; accept the resting heart rate suggestion if offered.
