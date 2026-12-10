import { Decoder, Stream as FitStream, Utils } from "@garmin/fitsdk";
import { parseGarminActivityId } from "../activity/garmin-id";
import { defaultActivityName } from "../activity/names";
import { capSamples } from "../activity/streams";
import type { ParsedActivity, ProfileHints, Stream } from "../activity/types";

type Msg = Record<string, unknown>;

const SEMI_TO_DEG = 180 / 2 ** 31;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const date = (v: unknown): Date | null => (v instanceof Date && !isNaN(v.getTime()) ? v : null);
const round = (v: number | null): number | null => (v == null ? null : Math.round(v));
/** Running cadence is stored per foot; steps per minute = 2 x (cadence + fractional part). */
const spm = (cad: unknown, frac: unknown): number | null => {
  const c = num(cad);
  return c == null ? null : 2 * (c + (num(frac) ?? 0));
};

const SEGMENT_KINDS: Record<string, "run" | "walk" | "stand"> = {
  rwdRun: "run",
  rwdWalk: "walk",
  rwdStand: "stand",
};

function sportName(session: Msg): string {
  const sport = typeof session.sport === "string" ? session.sport : "other";
  const sub = typeof session.subSport === "string" ? session.subSport : "";
  if (sport === "running") {
    if (sub === "treadmill") return "treadmill";
    if (sub === "trail") return "trail_running";
    return "running";
  }
  return sport === "walking" ? "walking" : "other";
}

/** Product name from file_id (e.g. "fr55"); an unknown product number is kept as text. */
function deviceName(fileId: Msg | undefined): string | null {
  const p = fileId?.garminProduct ?? fileId?.product;
  return typeof p === "string" ? p : typeof p === "number" ? String(p) : null;
}

/**
 * The watch's zone edges. hrZoneHighBoundary is always in bpm; hrCalcType only says how the
 * watch chose them (a Forerunner 55 writes bpm with hrCalcType "percentMaxHr").
 */
function watchZoneBounds(tiz: Msg | undefined): number[] | null {
  const raw = tiz?.hrZoneHighBoundary;
  if (!Array.isArray(raw) || raw.length !== 6 || !raw.every((v) => typeof v === "number"))
    return null;
  return raw as number[];
}

function profileHints(tiz: Msg | undefined, user: Msg | undefined): ProfileHints | null {
  const height = num(user?.height);
  const gender = user?.gender;
  const hints: ProfileHints = {
    maxHr: round(
      num(tiz?.maxHeartRate) ??
        num(user?.defaultMaxRunningHeartRate) ??
        num(user?.defaultMaxHeartRate),
    ),
    restingHr: round(num(user?.restingHeartRate) ?? num(tiz?.restingHeartRate)),
    weightKg: num(user?.weight),
    heightCm: height == null ? null : Math.round(height * 1000) / 10,
    sex: gender === "male" || gender === "female" ? gender : null,
  };
  return Object.values(hints).some((v) => v != null) ? hints : null;
}

/** Read a Garmin FIT activity file into the app's normalised shape. Throws with a readable reason. */
export function parseFit(bytes: Uint8Array, fileName: string): ParsedActivity {
  let messages: Record<string, Msg[]>;
  try {
    const decoder = new Decoder(FitStream.fromByteArray(bytes));
    if (!decoder.isFIT() || !decoder.checkIntegrity()) throw new Error("bad");
    const result = decoder.read();
    messages = result.messages as Record<string, Msg[]>;
  } catch {
    throw new Error("Not a valid FIT file");
  }

  const session = messages.sessionMesgs?.[0];
  const records = messages.recordMesgs ?? [];
  if (!session || records.length === 0) throw new Error("Not an activity file");

  const start =
    date(session.startTime) ?? records.map((r) => date(r.timestamp)).find((d) => d != null) ?? null;
  if (!start) throw new Error("Not an activity file");
  const t0 = start.getTime();

  const stream: Stream = { t: [], lat: [], lng: [], dist: [], alt: [], hr: [], cad: [], spd: [] };
  let hasGps = false;
  for (const r of records) {
    const ts = date(r.timestamp);
    if (!ts) continue;
    const t = (ts.getTime() - t0) / 1000;
    if (t < 0 || (stream.t.length && t <= stream.t[stream.t.length - 1])) continue;
    const lat = num(r.positionLat);
    const lng = num(r.positionLong);
    const has = lat != null && lng != null;
    hasGps ||= has;
    stream.t.push(t);
    stream.lat.push(has ? lat * SEMI_TO_DEG : null);
    stream.lng.push(has ? lng * SEMI_TO_DEG : null);
    stream.dist.push(num(r.distance));
    stream.alt.push(num(r.enhancedAltitude) ?? num(r.altitude));
    stream.hr.push(num(r.heartRate));
    stream.cad.push(spm(r.cadence, r.fractionalCadence));
    stream.spd.push(num(r.enhancedSpeed) ?? num(r.speed));
  }
  if (stream.t.length === 0) throw new Error("Not an activity file");

  const lastT = stream.t[stream.t.length - 1];
  const lastDist = [...stream.dist].reverse().find((d) => d != null) ?? 0;
  const elapsedS = num(session.totalElapsedTime) || lastT;
  const movingS = num(session.totalTimerTime) || elapsedS;
  if (!(elapsedS > 0) || !(movingS > 0)) throw new Error("Not an activity file");

  const offsetOf = (d: unknown) => Math.max(0, ((date(d)?.getTime() ?? t0) - t0) / 1000);
  const activity = messages.activityMesgs?.[0];
  // localTimestamp is plain FIT seconds in local time; the offset is its difference from the UTC timestamp.
  const localSecs = num(activity?.localTimestamp);
  const stamp = date(activity?.timestamp);
  const utcOffsetMin =
    localSecs != null && stamp
      ? Math.round((Utils.FIT_EPOCH_MS + localSecs * 1000 - stamp.getTime()) / 60000)
      : 0;

  const segments = (messages.splitMesgs ?? []).map((s) => ({
    kind: SEGMENT_KINDS[String(s.splitType)] ?? ("other" as const),
    startOffsetS: offsetOf(s.startTime),
    durationS: num(s.totalTimerTime) ?? num(s.totalElapsedTime) ?? 0,
    distanceM: num(s.totalDistance) ?? 0,
    avgSpeedMps: num(s.avgSpeed),
    avgHr: round(num(s.avgHeartRate)),
    maxHr: round(num(s.maxHeartRate)),
    avgCadenceSpm: round(spm(s.avgCadence, null)),
  }));

  const sessionTiz = (messages.timeInZoneMesgs ?? []).find((m) => m.referenceMesg === "session");
  const startedAt = start.toISOString();
  const fileId = messages.fileIdMesgs?.[0];

  return {
    source: "fit",
    sport: sportName(session),
    name: defaultActivityName(startedAt, utcOffsetMin),
    startedAt,
    utcOffsetMin,
    elapsedS,
    movingS,
    distanceM: num(session.totalDistance) ?? lastDist,
    avgHr: round(num(session.avgHeartRate)),
    maxHr: round(num(session.maxHeartRate)),
    avgCadenceSpm: round(spm(session.avgCadence, session.avgFractionalCadence)),
    ascentM: num(session.totalAscent),
    descentM: num(session.totalDescent),
    calories: round(num(session.totalCalories)),
    avgTempC: num(session.avgTemperature),
    hasGps,
    garminDevice: deviceName(fileId),
    garminActivityId: parseGarminActivityId(fileName),
    isRunWalk: segments.some((s) => s.kind === "run") && segments.some((s) => s.kind === "walk"),
    laps: (messages.lapMesgs ?? []).map((l) => ({
      startOffsetS: offsetOf(l.startTime),
      durationS: num(l.totalElapsedTime) ?? 0,
      distanceM: num(l.totalDistance) ?? 0,
      avgHr: round(num(l.avgHeartRate)),
      maxHr: round(num(l.maxHeartRate)),
      avgCadenceSpm: round(spm(l.avgCadence, null)),
      ascentM: num(l.totalAscent),
    })),
    segments,
    stream: capSamples(stream),
    watchZoneBounds: watchZoneBounds(sessionTiz),
    profileHints: profileHints(sessionTiz, messages.userProfileMesgs?.[0]),
  };
}
