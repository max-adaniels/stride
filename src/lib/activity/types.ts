import { z } from "@/lib/zod";

export const MAX_SAMPLES = 21600;

const nullableNumbers = z.array(z.number().nullable()).max(MAX_SAMPLES);

/** Parallel arrays at the watch's own recording interval; `t` is seconds from the start. */
export const streamSchema = z
  .object({
    t: z.array(z.number()).max(MAX_SAMPLES),
    lat: nullableNumbers,
    lng: nullableNumbers,
    dist: nullableNumbers,
    alt: nullableNumbers,
    hr: nullableNumbers,
    cad: nullableNumbers,
    spd: nullableNumbers,
  })
  .refine(
    (s) => [s.lat, s.lng, s.dist, s.alt, s.hr, s.cad, s.spd].every((a) => a.length === s.t.length),
    "Stream arrays must all have the same length",
  );
export type Stream = z.infer<typeof streamSchema>;

export const lapSchema = z.object({
  startOffsetS: z.number().min(0),
  durationS: z.number().min(0),
  distanceM: z.number().min(0),
  avgHr: z.number().nullable(),
  maxHr: z.number().nullable(),
  avgCadenceSpm: z.number().nullable(),
  ascentM: z.number().nullable(),
});

export const segmentSchema = z.object({
  kind: z.enum(["run", "walk", "stand", "other"]),
  startOffsetS: z.number().min(0),
  durationS: z.number().min(0),
  distanceM: z.number().min(0),
  avgSpeedMps: z.number().nullable(),
  avgHr: z.number().nullable(),
  maxHr: z.number().nullable(),
  avgCadenceSpm: z.number().nullable(),
});

export const profileHintsSchema = z.object({
  maxHr: z.number().nullable(),
  restingHr: z.number().nullable(),
  weightKg: z.number().nullable(),
  heightCm: z.number().nullable(),
  sex: z.enum(["female", "male", "other"]).nullable(),
});
export type ProfileHints = z.infer<typeof profileHintsSchema>;

export const parsedActivitySchema = z.object({
  source: z.enum(["fit", "gpx", "tcx"]),
  sport: z.string().min(1).max(40),
  name: z.string().min(1).max(200),
  startedAt: z.iso.datetime(),
  utcOffsetMin: z.number().int().min(-840).max(840),
  elapsedS: z.number().positive(),
  movingS: z.number().positive(),
  distanceM: z.number().min(0),
  avgHr: z.number().nullable(),
  maxHr: z.number().nullable(),
  avgCadenceSpm: z.number().nullable(),
  ascentM: z.number().nullable(),
  descentM: z.number().nullable(),
  calories: z.number().nullable(),
  avgTempC: z.number().nullable(),
  hasGps: z.boolean(),
  garminDevice: z.string().max(80).nullable(),
  garminActivityId: z.number().int().positive().nullable(),
  isRunWalk: z.boolean(),
  laps: z.array(lapSchema).max(500),
  segments: z.array(segmentSchema).max(2000),
  stream: streamSchema.nullable(),
  watchZoneBounds: z.array(z.number()).length(6).nullable(),
  profileHints: profileHintsSchema.nullable(),
});
export type ParsedActivity = z.infer<typeof parsedActivitySchema>;

export const normalisedActivitySchema = parsedActivitySchema.extend({
  fileSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export type NormalisedActivity = z.infer<typeof normalisedActivitySchema>;
