import { XMLParser, XMLValidator } from "fast-xml-parser";
import { ascentDescent, haversineM, mean } from "../activity/geo";
import { defaultActivityName } from "../activity/names";
import { capSamples } from "../activity/streams";
import type { ParsedActivity, Stream } from "../activity/types";

const MAX_PAUSE_S = 30;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  isArray: (name) => name === "trk" || name === "trkseg" || name === "trkpt",
});

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

type Pt = {
  ms: number;
  lat: number;
  lng: number;
  ele: number | null;
  hr: number | null;
  cad: number | null;
};

/** Read a GPX track. Running cadence from `gpxtpx:cad` is per foot, so it is doubled to steps per minute. */
export function parseGpx(text: string, fileName: string): ParsedActivity {
  void fileName;
  const bad = () => new Error("Not a valid GPX file");
  if (XMLValidator.validate(text) !== true) throw bad();
  const doc = parser.parse(text) as { gpx?: { trk?: Record<string, unknown>[] } };
  const tracks = doc.gpx?.trk ?? [];

  const pts: Pt[] = [];
  for (const trk of tracks) {
    for (const seg of (trk.trkseg as Record<string, unknown>[] | undefined) ?? []) {
      for (const p of (seg.trkpt as Record<string, unknown>[] | undefined) ?? []) {
        const ms = Date.parse(String(p.time ?? ""));
        const lat = num(p["@_lat"]);
        const lng = num(p["@_lon"]);
        if (!Number.isFinite(ms) || lat == null || lng == null) continue;
        const tpe = (p.extensions as Record<string, Record<string, unknown>> | undefined)
          ?.TrackPointExtension;
        const cad = num(tpe?.cad);
        pts.push({
          ms,
          lat,
          lng,
          ele: num(p.ele),
          hr: num(tpe?.hr),
          cad: cad == null ? null : cad * 2,
        });
      }
    }
  }
  if (pts.length < 2) throw bad();

  const t0 = pts[0].ms;
  const stream: Stream = { t: [], lat: [], lng: [], dist: [], alt: [], hr: [], cad: [], spd: [] };
  let dist = 0;
  let moving = 0;
  let prev: Pt | null = null;
  for (const p of pts) {
    const t = (p.ms - t0) / 1000;
    if (prev) {
      const dt = t - stream.t[stream.t.length - 1];
      if (dt <= 0) continue;
      dist += haversineM(prev.lat, prev.lng, p.lat, p.lng);
      if (dt <= MAX_PAUSE_S) moving += dt;
    }
    stream.t.push(t);
    stream.lat.push(p.lat);
    stream.lng.push(p.lng);
    stream.dist.push(dist);
    stream.alt.push(p.ele);
    stream.hr.push(p.hr);
    stream.cad.push(p.cad);
    stream.spd.push(null);
    prev = p;
  }
  const elapsedS = stream.t[stream.t.length - 1];
  if (!(elapsedS > 0)) throw bad();

  const startedAt = new Date(t0).toISOString();
  const trk = tracks[0] ?? {};
  const type = String(trk.type ?? "").toLowerCase();
  const climb = ascentDescent(stream.alt);
  const hrs = stream.hr.filter((h): h is number => h != null);
  const avgHr = mean(stream.hr);
  const avgCad = mean(stream.cad);

  return {
    source: "gpx",
    sport: type.includes("walk")
      ? "walking"
      : type.includes("run") || type === ""
        ? "running"
        : "other",
    name:
      typeof trk.name === "string" && trk.name.trim()
        ? trk.name.trim()
        : defaultActivityName(startedAt, 0),
    startedAt,
    utcOffsetMin: 0,
    elapsedS,
    movingS: moving > 0 ? moving : elapsedS,
    distanceM: dist,
    avgHr: avgHr == null ? null : Math.round(avgHr),
    maxHr: hrs.length ? Math.max(...hrs) : null,
    avgCadenceSpm: avgCad == null ? null : Math.round(avgCad),
    ascentM: climb?.ascent ?? null,
    descentM: climb?.descent ?? null,
    calories: null,
    avgTempC: null,
    hasGps: true,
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
