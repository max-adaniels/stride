import { z } from "@/lib/zod";
import { defaultActivityName } from "./activity/names";

/** Seconds from "h:mm:ss", "mm:ss" or plain seconds; null when unreadable or not above zero. */
export function parseDuration(text: string): number | null {
  const t = text.trim();
  if (!/^\d+(:\d{1,2}){0,2}$/.test(t)) return null;
  const parts = t.split(":").map(Number);
  if (parts.length > 1 && parts.slice(1).some((p) => p > 59)) return null;
  const secs = parts.reduce((acc, p) => acc * 60 + p, 0);
  return secs > 0 ? secs : null;
}

export function offsetMinutes(instantMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((asUtc - Math.floor(instantMs / 1000) * 1000) / 60000);
}

/** The UTC instant at which the wall clock in `timeZone` reads `date` `time`. */
export function zonedToUtcIso(date: string, time: string, timeZone: string): string {
  const [y, mo, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - offsetMinutes(guess, timeZone) * 60000;
  t = guess - offsetMinutes(t, timeZone) * 60000;
  return new Date(t).toISOString();
}

const blank = (v: unknown) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v);

const optionalNumber = (min: number, max: number, int = true) =>
  z.preprocess(
    (v) => (blank(v) === null ? null : Number(v)),
    (int ? z.number().int() : z.number()).min(min).max(max).nullable(),
  );

const RUN_TYPES = ["easy", "long", "recovery", "tempo", "intervals", "race", "other"] as const;

export type ManualRunInput = {
  date: string;
  time: string;
  distanceKm: number;
  durationS: number;
  avgHr: number | null;
  maxHr: number | null;
  cadenceSpm: number | null;
  ascentM: number | null;
  runType: (typeof RUN_TYPES)[number] | null;
  perceivedEffort: number | null;
  notes: string | null;
};

/** Form values arrive as strings. The start time is checked against `now` in the profile time zone. */
export function manualRunSchema(timeZone: string, now: Date = new Date()) {
  return z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a date"),
      time: z.string().regex(/^\d{2}:\d{2}$/, "Enter a start time"),
      distanceKm: z.preprocess(
        (v) => (blank(v) === null ? NaN : Number(v)),
        z
          .number("Enter the distance")
          .gt(0, "Distance must be above zero")
          .max(500, "That distance looks too long"),
      ),
      duration: z.string().min(1, "Enter the time taken"),
      avgHr: optionalNumber(30, 250),
      maxHr: optionalNumber(30, 250),
      cadenceSpm: optionalNumber(30, 300),
      ascentM: optionalNumber(0, 20000, false),
      runType: z.preprocess((v) => blank(v), z.enum(RUN_TYPES).nullable()),
      perceivedEffort: optionalNumber(1, 10),
      notes: z.preprocess(
        (v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null),
        z.string().max(2000, "Notes are limited to 2000 characters").nullable(),
      ),
    })
    .transform((v, ctx): ManualRunInput => {
      const durationS = parseDuration(v.duration);
      if (durationS == null) {
        ctx.addIssue({
          code: "custom",
          path: ["duration"],
          message: "Enter the time as h:mm:ss or mm:ss, above zero",
        });
        return z.NEVER;
      }
      if (v.avgHr != null && v.maxHr != null && v.avgHr > v.maxHr) {
        ctx.addIssue({
          code: "custom",
          path: ["avgHr"],
          message: "Average heart rate cannot be above the maximum",
        });
      }
      const [y, mo, d] = v.date.split("-").map(Number);
      const [h, mi] = v.time.split(":").map(Number);
      const probe = new Date(Date.UTC(y, mo - 1, d));
      if (
        probe.getUTCFullYear() !== y ||
        probe.getUTCMonth() !== mo - 1 ||
        probe.getUTCDate() !== d
      ) {
        ctx.addIssue({ code: "custom", path: ["date"], message: "That date does not exist" });
        return z.NEVER;
      }
      if (h > 23 || mi > 59) {
        ctx.addIssue({ code: "custom", path: ["time"], message: "That time does not exist" });
        return z.NEVER;
      }
      if (Date.parse(zonedToUtcIso(v.date, v.time, timeZone)) > now.getTime()) {
        ctx.addIssue({
          code: "custom",
          path: ["time"],
          message: "The run cannot start in the future",
        });
      }
      if (durationS / v.distanceKm > 99000) {
        ctx.addIssue({
          code: "custom",
          path: ["distanceKm"],
          message: "The distance is too short for the time",
        });
      }
      return { ...v, durationS };
    });
}

/** The `activities` insert for a hand-entered run. */
export function toActivityRow(input: ManualRunInput, timeZone: string, userId: string) {
  const startedAt = zonedToUtcIso(input.date, input.time, timeZone);
  const offset = offsetMinutes(Date.parse(startedAt), timeZone);
  return {
    user_id: userId,
    source: "manual" as const,
    sport: "running",
    name: defaultActivityName(startedAt, offset),
    run_type: input.runType,
    started_at: startedAt,
    timezone: timeZone,
    elapsed_s: input.durationS,
    moving_s: input.durationS,
    distance_m: Math.round(input.distanceKm * 10000) / 10,
    avg_hr: input.avgHr,
    max_hr: input.maxHr,
    avg_cadence_spm: input.cadenceSpm,
    ascent_m: input.ascentM,
    perceived_effort: input.perceivedEffort,
    notes: input.notes,
    has_gps: false,
    utc_offset_min: offset,
    is_run_walk: false,
  };
}
