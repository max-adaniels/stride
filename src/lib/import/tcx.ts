import { XMLParser, XMLValidator } from "fast-xml-parser";
import { ascentDescent, mean } from "../activity/geo";
import { defaultActivityName } from "../activity/names";
import { capSamples } from "../activity/streams";
import type { ParsedActivity, Stream } from "../activity/types";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => ["Activity", "Lap", "Track", "Trackpoint"].includes(name),
});

type X = Record<string, unknown>;

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const list = (v: unknown): X[] =>
  Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : [];

/** Read a TCX file. Running cadence is per foot, so it is doubled to steps per minute. */
export function parseTcx(text: string, fileName: string): ParsedActivity {
  void fileName;
  const bad = () => new Error("Not a valid TCX file");
  if (XMLValidator.validate(text) !== true) throw bad();
  const doc = parser.parse(text) as X;
  const root = doc.TrainingCenterDatabase as X | undefined;
  const activity = list((root?.Activities as X | undefined)?.Activity)[0];
  if (!activity) throw bad();

  const laps = list(activity.Lap);
  const points = laps.flatMap((lap) => list(lap.Track).flatMap((track) => list(track.Trackpoint)));
  const rows = points
    .map((p) => ({ p, ms: Date.parse(String(p.Time ?? "")) }))
    .filter((r) => Number.isFinite(r.ms));
  if (rows.length < 2) throw bad();

  const t0 = rows[0].ms;
  const stream: Stream = { t: [], lat: [], lng: [], dist: [], alt: [], hr: [], cad: [], spd: [] };
  let hasGps = false;
  for (const { p, ms } of rows) {
    const t = (ms - t0) / 1000;
    if (stream.t.length && t <= stream.t[stream.t.length - 1]) continue;
    const pos = p.Position as X | undefined;
    const lat = num(pos?.LatitudeDegrees);
    const lng = num(pos?.LongitudeDegrees);
    const has = lat != null && lng != null;
    hasGps ||= has;
    const cad = num(p.Cadence);
    stream.t.push(t);
    stream.lat.push(has ? lat : null);
    stream.lng.push(has ? lng : null);
    stream.dist.push(num(p.DistanceMeters));
    stream.alt.push(num(p.AltitudeMeters));
    stream.hr.push(num((p.HeartRateBpm as X | undefined)?.Value));
    stream.cad.push(cad == null ? null : cad * 2);
    stream.spd.push(null);
  }
  const elapsedS = stream.t[stream.t.length - 1];
  if (!(elapsedS > 0)) throw bad();

  const lapTime = laps.reduce((sum, l) => sum + (num(l.TotalTimeSeconds) ?? 0), 0);
  const lapDist = laps.reduce((sum, l) => sum + (num(l.DistanceMeters) ?? 0), 0);
  const lastDist = [...stream.dist].reverse().find((d) => d != null) ?? 0;
  const startedAt = new Date(t0).toISOString();
  const climb = ascentDescent(stream.alt);
  const hrs = stream.hr.filter((h): h is number => h != null);
  const avgHr = mean(stream.hr);
  const avgCad = mean(stream.cad);

  return {
    source: "tcx",
    sport: activity["@_Sport"] === "Running" ? "running" : "other",
    name: defaultActivityName(startedAt, 0),
    startedAt,
    utcOffsetMin: 0,
    elapsedS,
    movingS: lapTime > 0 ? lapTime : elapsedS,
    distanceM: lapDist > 0 ? lapDist : lastDist,
    avgHr: avgHr == null ? null : Math.round(avgHr),
    maxHr: hrs.length ? Math.max(...hrs) : null,
    avgCadenceSpm: avgCad == null ? null : Math.round(avgCad),
    ascentM: climb?.ascent ?? null,
    descentM: climb?.descent ?? null,
    calories: null,
    avgTempC: null,
    hasGps,
    garminDevice: null,
    garminActivityId: null,
    isRunWalk: false,
    laps: [],
    segments: [],
    stream: capSamples(stream),
    watchZoneBounds: null,
    profileHints: null,
  };
}
