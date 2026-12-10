import { strToU8, zipSync } from "fflate";
import { formatDuration } from "@/lib/format";
import { localDate } from "@/lib/trends/weeks";

/** The columns of a run that the readable CSV uses (plus the file link for originals). */
export type ExportActivity = {
  id: string;
  started_at: string;
  name: string;
  run_type: string;
  distance_m: number | null;
  moving_s: number | null;
  elapsed_s: number | null;
  avg_pace_s_per_km: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  ascent_m: number | null;
  perceived_effort: number | null;
  notes: string | null;
  source: string;
  file_sha256: string | null;
};

/** A body_measurements row as stored. */
export type ExportBody = {
  measured_on: string;
  weight_kg: number;
  body_fat_pct: number | null;
  resting_hr: number | null;
  note: string | null;
};

type Cell = string | number | null;

const field = (v: Cell) => {
  if (v == null) return "";
  const s = String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** RFC 4180 CSV: a header row, CRLF line ends, a trailing line end. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(field).join(",") + "\r\n").join("");
}

const time = (s: number | null) => (s == null ? null : formatDuration(s));
const round = (n: number | null) => (n == null ? null : Math.round(n));

export function activitiesCsv(rows: ExportActivity[], timeZone: string): string {
  return toCsv(
    [
      "Date",
      "Name",
      "Run type",
      "Distance (km)",
      "Moving time",
      "Elapsed time",
      "Average pace (/km)",
      "Average heart rate",
      "Max heart rate",
      "Elevation gain (m)",
      "Perceived effort",
      "Notes",
      "Source",
      "Id",
    ],
    rows.map((r) => [
      localDate(r.started_at, timeZone),
      r.name,
      r.run_type,
      r.distance_m == null ? null : Number((r.distance_m / 1000).toFixed(2)),
      time(r.moving_s),
      time(r.elapsed_s),
      time(r.avg_pace_s_per_km),
      round(r.avg_hr),
      round(r.max_hr),
      round(r.ascent_m),
      r.perceived_effort,
      r.notes,
      r.source,
      r.id,
    ]),
  );
}

export function bodyCsv(rows: ExportBody[]): string {
  return toCsv(
    ["Date", "Weight (kg)", "Body fat (%)", "Resting heart rate", "Note"],
    rows.map((r) => [r.measured_on, r.weight_kg, r.body_fat_pct, r.resting_hr, r.note]),
  );
}

export function readme(o: {
  exportedOn: string;
  missing: { name: string; date: string }[];
}): string {
  const lines = [
    "Stride data export",
    `Exported on ${o.exportedOn}.`,
    "",
    "activities.csv  One row per run, easy to open in a spreadsheet.",
    "body.csv        Your body log.",
    "data/           Every table, as stored, in JSON. data/streams/ holds one file per run.",
    "originals/      The watch files you imported, as uploaded.",
    "",
    "Distances are in metres, times in seconds, heart rate in beats per minute, weight in kg.",
    "(activities.csv shows distance in km and times as minutes:seconds.)",
  ];
  if (o.missing.length > 0) {
    lines.push("", "Original files not included:");
    for (const m of o.missing) lines.push(`${m.date} ${m.name}`);
  }
  return lines.join("\r\n") + "\r\n";
}

/** Zips text (as UTF-8) and bytes in one go. */
export function buildZip(files: Record<string, Uint8Array | string>): Uint8Array {
  const input: Record<string, Uint8Array> = {};
  for (const [name, v] of Object.entries(files))
    input[name] = typeof v === "string" ? strToU8(v) : v;
  return zipSync(input);
}
