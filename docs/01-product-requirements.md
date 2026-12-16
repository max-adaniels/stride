# 01 Product Requirements: Stride

## 1. Problem and goal

Garmin Connect shows numbers but says little about what they mean. Strava shows a feed but is built for sharing, not for personal coaching. The owner runs with a Garmin Forerunner 55 and wants a private app that takes the run data, shows the route, compares the run to earlier runs, and says plainly what went well, what went wrong, and what to change.

**Goal:** after any run, the owner can import it in under a minute and read an honest, specific assessment with a map, comparison to similar past runs, and clear next steps.

## 2. Users and roles

| Role    | Who                             | Can do                             |
| ------- | ------------------------------- | ---------------------------------- |
| Runner  | Anyone with a confirmed account | Everything, on their own data only |
| Visitor | Anyone not signed in            | Sees the sign-in page only         |

Decision: private accounts. Anyone can register, but each account sees only its own data. No social features, no sharing between accounts.

## 3. Success measures

- Importing one run from a FIT file takes under 60 seconds from opening the app to seeing the result.
- Importing a Garmin full-account export of 500 runs completes with no manual steps and reports skipped duplicates and failures.
- Every analysed run shows at least one thing done well and at least one thing to improve, or says explicitly that nothing stood out.
- Every finding shows the numbers it is based on (evidence), so the owner can check it.
- Re-importing the same file never creates a duplicate.

## 4. Scope

**In scope (version 1):** import from FIT files (USB from the watch, Garmin Connect single-activity export, Garmin full-account export), manual entry, activity history, activity detail with charts, route map, rules-based analysis and coaching, comparison with previous runs, dashboard, trends, optional AI-written summary, edit/delete/export, privacy zones on maps, installable web app.

**Out of scope:** social feed, followers, kudos, segments and leaderboards, live tracking, structured workout planning pushed to the watch, training plans, cycling/swimming analysis (other sports are stored with basic stats only), sharing between accounts, native mobile apps, payments.

**Later:** race goal mode (F16), automatic Garmin sync (F17).

## 5. Features

### F1 Accounts: email and password (must)

- **Description:** Register with email and password; the email is confirmed once by a link. After that, sign in with email and password. Forgot password sends a reset link.
- **User story:** As a runner, I want my own account with my running and heart-rate data locked to me so nobody else can read it.
- **Acceptance criteria:**
  - Registering sends a confirmation email; an unconfirmed account cannot sign in and can ask for the email again.
  - A wrong password and an unknown email get the same message: "Email or password is wrong."
  - Sign-in, sign-up and every write are rate-limited.
  - Every page except the sign-in page redirects to sign-in when not signed in.
  - Sessions last 30 days on a device, and the owner can sign out.
  - Database rules also block access to other users' rows (see file 05).

### F2 Profile and settings (must)

- **Description:** The owner sets birth year, maximum heart rate, resting heart rate, units (km/min per km default; miles optional), time zone (default Africa/Johannesburg), and the toggle for AI summaries.
- **User story:** As the owner, I want my own heart-rate zones so the feedback fits my body, not a generic chart.
- **Acceptance criteria:**
  - If maximum heart rate is blank, the app estimates it as 208 minus 0.7 times age and labels it "estimated".
  - Once runs are imported, Settings also shows the highest 5-second average heart rate seen across all runs as a suggested maximum, labelled "observed"; the owner chooses whether to use it.
  - A zone method setting offers "Match my watch" (default) and "Heart-rate reserve". Match my watch uses the maximum heart rate and the five zone boundaries stored in imported files (the Forerunner 55 uses percent of maximum), so Stride's zones agree with Garmin Connect. Heart-rate reserve uses maximum and resting heart rate. Zones are shown as five bands with bpm ranges.
  - When an imported file contains profile data, a card offers the watch's maximum heart rate, resting heart rate and zone boundaries, labelled "from watch". The owner chooses Use or Not now; nothing is applied automatically.
  - Changing settings re-runs analysis for all activities in the background and shows progress.
  - Units apply everywhere (pace, distance, elevation).

### F3 FIT file import (must)

- **Description:** Import one or many activity files from the watch. Methods: drag and drop; multi-file picker; on Chrome/Edge desktop, "Import from watch folder" to pick the watch's GARMIN/Activity folder, which remembers the folder and imports only files not seen before. GPX and TCX files are accepted too (should).
- **User story:** As the owner, I want to plug in my watch and bring in new runs without hunting for files.
- **Acceptance criteria:**
  - A valid `.fit` file from a Forerunner 55 produces an activity with distance, time, pace, heart rate, cadence, laps, route (if GPS), and the per-second data.
  - Selecting 50 files at once imports them all and shows a per-file result: imported, duplicate (skipped), or failed with a reason.
  - A duplicate (same file contents, or same start time and duration within 5 seconds) is skipped, never created twice.
  - A broken or unsupported file fails alone and does not stop the rest.
  - Files without GPS (treadmill, indoor) import and are marked "no route".
  - The original file is kept so analysis can be re-run later.
  - Run/walk segments (the watch's "run", "walk" and "stand" splits), the watch's heart-rate zone data and the profile block (maximum and resting heart rate, weight, height, sex) are read when present. Profile values are only offered to the owner (F2, F19), never applied automatically.
  - Files from Garmin Connect named `<number>_ACTIVITY.fit` are recognised: the number is stored as the Garmin activity ID and used for duplicate detection.
  - The start time shown is the owner's local time, taken from the file's local timestamp.
  - Recording intervals vary (1 to 14 seconds in the sample file); nothing assumes one sample per second.
  - On browsers without the folder picker, the page explains and offers the multi-file picker.

### F4 Garmin Connect export import (must)

- **Description:** Import a `.zip` from Garmin: either a single activity's "Export Original" zip, or the full account data export. The importer opens zips (including zips inside zips) and imports every FIT file found.
- **User story:** As the owner, I want to bring in my full history from Garmin Connect once, and single runs later if I skip the USB cable.
- **Acceptance criteria:**
  - A single-activity zip imports one activity.
  - A full-account export zip imports all running activities found and reports counts of imported, duplicate and failed.
  - Import runs without freezing the page, shows a progress bar, and can be cancelled.
  - The Import page shows short step-by-step instructions for getting each kind of zip from Garmin Connect.

### F5 Manual run entry (must)

- **Description:** A form to add a run without a file.
- **User story:** As the owner, I want to log a run done without my watch.
- **Acceptance criteria:**
  - Required: date and time, distance, duration. Optional: average heart rate, maximum heart rate, cadence, ascent, run type, perceived effort (1 to 10), notes.
  - Pace is calculated, not typed.
  - Manual activities show "manual" and have no map or charts.
  - Analysis runs on whatever fields exist and skips rules that need missing data.

### F6 Activity history (must)

- **Description:** A list of all activities, newest first, with filters.
- **User story:** As the owner, I want to browse my runs and find one quickly.
- **Acceptance criteria:**
  - Each row shows date, name, run type, distance, time, pace, average heart rate, verdict badge, and a small route thumbnail when available.
  - Filter by date range, run type, distance range, source (file/manual); search by name or notes.
  - Loads 30 at a time with "load more".
  - Empty state points to the Import page.

### F7 Activity detail and charts (must)

- **Description:** One page per activity with headline stats, kilometre splits, laps, and charts of pace, heart rate (with zone bands), elevation and cadence over distance.
- **User story:** As the owner, I want to see how a run unfolded, not just the averages.
- **Acceptance criteria:**
  - Shows distance, moving time, average pace, average and max heart rate, cadence in steps per minute, ascent/descent, calories if present, time in each heart-rate zone.
  - Splits table highlights fastest and slowest split.
  - Hovering a chart moves a marker on the map and the reverse (when GPS exists).
  - Charts remain responsive on a 360 px wide phone and with 3-hour runs.
  - Run type, name, notes and perceived effort can be edited (F14).

### F8 Route map (must)

- **Description:** Interactive map of the route.
- **User story:** As the owner, I want to see where I ran and where I was fast or tired.
- **Acceptance criteria:**
  - Route line with start and finish markers and kilometre markers.
  - Toggle to colour the line by pace or by heart rate, with a legend.
  - Map fits the route on load; pan and zoom work on touch and mouse.
  - Activities without GPS show "No route recorded", not an empty map.
  - Map attribution is visible.
  - Privacy zones (F15) are honoured.

### F9 Run analysis and coaching feedback (must)

- **Description:** A rules engine reads each activity and produces findings, each marked Strength, OK, Watch, or Problem, with the evidence and a concrete suggestion. A verdict summarises the run.
- **User story:** As the owner, I want to be told what I did well, what I did wrong, and what to change.
- **Acceptance criteria:**
  - Findings come from the catalogue in section 7; each shows title, plain-language explanation, evidence numbers, and suggestion.
  - The page groups findings: "What went well", "What to improve", "Worth knowing".
  - Verdict is one of: Strong run, Solid run, Needs attention, Not enough data.
  - Rules whose input data is missing are skipped silently; the page lists "Not assessed: cadence (not recorded)".
  - Non-running activities get only heart-rate zone and consistency findings.
  - Wording avoids medical claims. Any finding about pain or injury only advises seeing a professional.
  - Re-running analysis on the same data gives the same result.
  - Run/walk activities are detected from the watch's run/walk splits (or inferred from speed when those are absent). Pacing, fade, heart-rate drift and cadence rules then use the running segments only, and the page shows run and walk segment statistics separately. The blended average pace is shown but not judged.

### F10 Compare with previous runs (must)

- **Description:** On an activity, compare against similar earlier runs; also a Compare page for any two activities.
- **User story:** As the owner, I want to know whether I am getting fitter or just having a good or bad day.
- **Acceptance criteria:**
  - "Similar runs" means same sport, distance within 15 percent; "same route" additionally means start within 200 m and distance within 10 percent.
  - Shows deltas against (a) the most recent similar run, (b) the best similar run by time, (c) the average of the last five similar runs: pace, average heart rate, efficiency (pace per heartbeat), cadence, time.
  - Shows a split-by-split overlay chart of the two runs.
  - Shows personal bests earned in this run (1 km, 1 mile, 5 km, 10 km, longest run) if any.
  - For run/walk activities the comparison uses average run-segment pace, share of time running and run-segment heart rate, not the blended pace.
  - If fewer than two similar runs exist, says so and shows what is missing.
  - Comparison text states whether a change is meaningful or within normal day-to-day variation (less than 2 percent pace change is treated as noise).

### F11 Dashboard (should)

- **Description:** Home page: this week at a glance, last run with its top finding, 8-week distance bars, current streak and rest days, latest personal bests.
- **User story:** As the owner, I want a quick read of where I stand when I open the app.
- **Acceptance criteria:**
  - Shows distance, time, run count this week versus last week.
  - Shows last run card with verdict and its single most important finding.
  - Empty state for new users leads to Import.
  - Loads in under 2 seconds with 1,000 activities.

### F12 Trends and training review (should)

- **Description:** Weekly and monthly charts plus period-level coaching: volume, pace at the same heart rate, easy/hard balance, consistency.
- **User story:** As the owner, I want to see whether my training is working and what to change.
- **Acceptance criteria:**
  - Charts: weekly distance, average pace, average heart rate, time in zones, efficiency over time, run count per week; ranges 4 weeks, 12 weeks, 1 year, all.
  - Period findings from section 7 (rules T1 to T5) with evidence.
  - Shows "What's working" and "What to change" lists for the selected range.
  - Needs at least 4 weeks of data for period findings, else says how much more is needed.

### F13 AI-written coaching summary (should)

- **Description:** A button that asks an AI model to turn the computed findings into a short, readable coaching note for a run or for the period.
- **User story:** As the owner, I want the numbers explained in plain, encouraging language.
- **Acceptance criteria:**
  - Off by default; switched on in Settings.
  - Only computed statistics and findings are sent; never GPS coordinates, name, or email.
  - Output is 120 to 250 words, referencing only numbers present in the input.
  - Result is saved and reused until the underlying data changes; a Regenerate button exists.
  - If the service fails, the rules-based feedback still shows and a retry option appears.

### F14 Edit, delete and export (should)

- **Description:** Edit run name, type, notes, effort; delete an activity; export all data; delete all data.
- **User story:** As the owner, I want control over my data.
- **Acceptance criteria:**
  - Editing run type re-runs analysis for that activity.
  - Deleting asks for confirmation and removes the activity, its data, findings and original file.
  - "Export my data" downloads a zip with activities as CSV and JSON plus the original files.
  - "Delete everything" requires typing DELETE and removes all rows and stored files.

### F15 Map privacy zones (should)

- **Description:** Define circles (for example around home) whose parts of the route are hidden on maps and thumbnails.
- **User story:** As the owner, I do not want my home address visible on screen when I show someone a run.
- **Acceptance criteria:**
  - Add zones by clicking the map or entering coordinates, with radius 100 to 1000 m.
  - Route portions inside any zone are not drawn; the line begins and ends at the zone edge.
  - A toggle on the activity page temporarily reveals the full route for the owner.

### F19 Body and personal details (should)

- **Description:** A Body page where the owner keeps personal details and a log of body measurements: height, sex (optional), weight entries over time, optional body-fat percentage, and resting heart rate readings.
- **User story:** As the owner, I want my weight and basic details recorded next to my running so I can see how they change over time.
- **Acceptance criteria:**
  - Profile details: height (cm) and sex (optional, used only for estimates and may be left blank). Birth year, maximum and resting heart rate stay in Settings (F2).
  - Add, edit and delete measurement entries with date, weight (kg), optional body-fat percentage, optional resting heart rate, optional note. One entry per date.
  - Shows a weight chart over time (range 4 weeks, 12 weeks, 1 year, all) with a 7-day average line, plus latest value and change over the chosen range.
  - The latest logged resting heart rate is offered as the resting heart rate in Settings (the owner confirms before it is used).
  - Trends (F12) can overlay weight on the weekly distance chart.
  - The app only records and charts these figures. It sets no weight targets and gives no diet, calorie or weight-loss advice, and no coaching rule uses weight.
  - Units follow the unit setting (kg or lb in the display; stored in kg).
  - When an imported file contains weight or height, the Body page offers them as a suggested entry dated to that activity. Nothing is saved until the owner accepts.
  - Included in "Export my data" and removed by "Delete everything" (F14).

### F16 Race goal mode (later)

Set a target race distance, date and time; coaching relates findings to the goal.

### F17 Automatic Garmin sync (later)

Pull new activities from Garmin Connect without manual import. Deferred because Garmin's official API requires an approved developer application, and unofficial methods may break or breach terms.

### F18 Installable web app (should)

- **Description:** The site can be installed to a phone's home screen and opens like an app.
- **User story:** As the owner, I want to open the app from my phone in one tap after a run.
- **Acceptance criteria:**
  - Has a web app manifest, icons and standalone display mode.
  - Previously viewed pages load without a connection with a clear "offline, showing saved data" banner.
  - Import and sign-in require a connection.

## 6. Priorities summary

- Must: F1, F2, F3, F4, F5, F6, F7, F8, F9, F10
- Should: F11, F12, F13, F14, F15, F18, F19
- Later: F16, F17

## 7. Appendix: coaching rules catalogue

Thresholds are starting heuristics, kept in one config file so they can be tuned. Every rule outputs: code, kind (Strength / OK / Watch / Problem), title, explanation, evidence, suggestion. All rules need the data listed; otherwise skipped.

### Per-run rules (F9)

For run/walk activities (detected from the watch's run/walk splits, or inferred where speed stays below 2.0 m/s with low cadence for at least 20 seconds), rules P1 to P4, H1, C1 and C2 use the running segments only. Rules W1 and W2 apply to run/walk activities.

| Code                         | Needs                                                            | Condition                                                                                                                                                                                                                                                                           | Result                                                                      |
| ---------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| P1 Even pacing               | splits, distance 3 km or more                                    | Coefficient of variation of km split paces under 3 percent (excluding first and last km, and ignoring splits with large ascent)                                                                                                                                                     | Strength: steady pacing                                                     |
| P2 Fading                    | splits, distance 3 km or more                                    | Second-half pace slower than first-half by 5 to 8 percent (Watch), over 8 percent (Problem)                                                                                                                                                                                         | Suggest starting 10 to 15 seconds per km slower                             |
| P3 Negative split            | splits                                                           | Second half faster than first by 2 percent or more, with heart-rate drift under 5 percent                                                                                                                                                                                           | Strength                                                                    |
| P4 Fast start                | splits                                                           | First 10 percent of distance faster than the run average by over 8 percent and P2 triggered                                                                                                                                                                                         | Watch: started too fast                                                     |
| H1 Heart-rate drift          | heart rate, duration 40 min or more, ignoring first 10 minutes   | Efficiency factor (speed per bpm) drops 5 to 8 percent from first to second half (Watch), over 8 percent (Problem); under 3 percent is Strength                                                                                                                                     | Suggest more easy aerobic running, hydration, and slower pacing on hot days |
| H2 Easy run too hard         | heart rate, run type easy/recovery/long                          | More than 30 percent of time in zone 3 or above (Problem at over 50 percent)                                                                                                                                                                                                        | Suggest slowing down; easy runs should feel conversational                  |
| H3 Hard run effort           | heart rate, run type tempo/intervals/race                        | Under 20 percent of time in zones 4 and 5                                                                                                                                                                                                                                           | Watch: hard session was not very hard                                       |
| H4 Well-judged easy run      | heart rate, run type easy                                        | 80 percent or more time in zones 1 and 2                                                                                                                                                                                                                                            | Strength                                                                    |
| C1 Cadence                   | cadence                                                          | Measured on running segments only. Average under 160 steps per minute at a running pace faster than 6:30 per km (Watch, low priority); 170 or more (OK). At slower running paces no verdict: the number is shown under Worth knowing with the change versus the owner's own history | Suggest slightly shorter, quicker steps; optional                           |
| C2 Cadence stability         | cadence                                                          | Cadence drops over 5 percent in the final third                                                                                                                                                                                                                                     | Watch: form fades late                                                      |
| E1 Personal best             | best efforts                                                     | New best for 1 km, 1 mile, 5 km, 10 km or longest run                                                                                                                                                                                                                               | Strength                                                                    |
| E2 Run vs similar            | comparison                                                       | Faster than average of last 5 similar runs by over 2 percent at equal or lower heart rate                                                                                                                                                                                           | Strength: fitter                                                            |
| E3 Slower, harder            | comparison                                                       | Slower by over 2 percent and average heart rate higher by over 3 bpm vs average of last 5 similar                                                                                                                                                                                   | Watch: possible fatigue, heat, or illness; consider rest                    |
| D1 Heart-rate data doubtful  | heart rate, cadence                                              | Heart rate within 5 bpm of cadence for over 5 minutes (wrist "cadence lock") or readings jump over 30 bpm in one second repeatedly                                                                                                                                                  | Info: treat heart-rate findings with caution; H-rules downgraded            |
| D2 GPS gaps                  | GPS                                                              | More than 5 percent of time without a position fix                                                                                                                                                                                                                                  | Info: distance and pace may be off                                          |
| W1 Run/walk pattern          | run/walk segments                                                | Always reported for run/walk activities: number of run and walk segments, average run pace, average walk pace, share of time running. Versus earlier similar sessions: running share up 5 points or more (Strength); down 5 points or more (OK, noted)                              | Info: shows progress in running share                                       |
| W2 Running intervals intense | heart rate, run/walk segments, run type not tempo/intervals/race | Average heart rate in running segments at 85 percent or more of maximum heart rate (Watch); 92 percent or more (Problem)                                                                                                                                                            | Suggest a slower running pace, shorter run intervals or longer walk breaks  |

### Period rules (F12), over the selected range, minimum 4 weeks

| Code                 | Condition                                                                                                                                        | Result                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| T1 Consistency       | Average under 2 runs per week (Problem); 3 or more (Strength); any gap over 7 days (Watch)                                                       | Suggest a realistic weekly pattern        |
| T2 Volume ramp       | Latest week's distance over 20 percent above the average of the previous 4 weeks (Watch); over 30 percent (Problem); up to 10 percent (Strength) | Suggest holding or cutting back next week |
| T3 Intensity balance | Under 70 percent of time in zones 1 and 2 (Problem); 75 percent or more (Strength)                                                               | Suggest making easy days easier           |
| T4 Efficiency trend  | Pace at zone 2 heart rate across 8 weeks improving over 2 percent (Strength), flat (OK), worsening over 2 percent (Watch)                        | Explain what the trend suggests           |
| T5 Rest              | Five or more consecutive days with a run (Watch)                                                                                                 | Suggest a rest or very easy day           |

## 8. Open questions

1. Does the owner's Forerunner 55 firmware record cadence and heart rate on every run? (Rules skip gracefully if not.)
2. Are the watch's file folder and Garmin's full-export layout as assumed? (Confirmed in build phase 2 with real files.)
3. Race goal mode (F16) stays "later": no race is planned.
