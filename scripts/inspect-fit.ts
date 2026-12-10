/**
 * Local-only check of a FIT file: prints what Stride would read from it and writes nothing.
 * Usage: npx tsx scripts/inspect-fit.ts path/to/file.fit
 * Compare the printed distance, time, average heart rate and cadence with Garmin Connect.
 * Real files hold location and health data: never commit them.
 */
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { parseFit } from "../src/lib/import/fit";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npx tsx scripts/inspect-fit.ts path/to/file.fit");
  process.exit(1);
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

try {
  const a = parseFit(new Uint8Array(readFileSync(path)), basename(path));
  const rows: [string, unknown][] = [
    ["File", basename(path)],
    ["Started (UTC)", a.startedAt],
    ["UTC offset (min)", a.utcOffsetMin],
    ["Distance (km)", (a.distanceM / 1000).toFixed(2)],
    ["Moving time", mmss(a.movingS)],
    ["Elapsed time", mmss(a.elapsedS)],
    ["Average HR / max HR", `${a.avgHr ?? "-"} / ${a.maxHr ?? "-"}`],
    ["Average cadence (spm)", a.avgCadenceSpm ?? "-"],
    ["Ascent / descent (m)", `${a.ascentM ?? "-"} / ${a.descentM ?? "-"}`],
    ["Records", a.stream?.t.length ?? 0],
    ["Laps", a.laps.length],
    [
      "Segments (run/walk/other)",
      `${a.segments.filter((s) => s.kind === "run").length}/${a.segments.filter((s) => s.kind === "walk").length}/${a.segments.filter((s) => s.kind !== "run" && s.kind !== "walk").length}`,
    ],
    ["Run/walk", a.isRunWalk],
    ["GPS", a.hasGps],
    ["Device", a.garminDevice ?? "-"],
    ["Garmin activity id", a.garminActivityId ?? "-"],
    ["Watch zone bounds", a.watchZoneBounds ? a.watchZoneBounds.join(", ") : "-"],
    ["Profile hints", a.profileHints ? JSON.stringify(a.profileHints) : "-"],
  ];
  for (const [k, v] of rows) console.log(`${k.padEnd(28)}${v}`);
} catch (e) {
  console.error(`Could not read ${path}: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
}
