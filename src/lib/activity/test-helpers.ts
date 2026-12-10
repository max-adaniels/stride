import type { ParsedActivity, Stream } from "./types";

type Point = {
  t: number;
  dist: number;
  hr?: number | null;
  cad?: number | null;
  alt?: number | null;
  lat?: number | null;
  lng?: number | null;
};

/** Build a Stream from explicit points (test helper). */
export function streamFrom(points: Point[]): Stream {
  return {
    t: points.map((p) => p.t),
    lat: points.map((p) => p.lat ?? null),
    lng: points.map((p) => p.lng ?? null),
    dist: points.map((p) => p.dist),
    alt: points.map((p) => p.alt ?? null),
    hr: points.map((p) => p.hr ?? null),
    cad: points.map((p) => p.cad ?? null),
    spd: points.map(() => null),
  };
}

/** Constant-speed stream sampled every `steps` seconds (or a repeating list of steps). */
export function constantStream(
  speedMps: number,
  durationS: number,
  steps: number | number[] = 5,
  extra: Partial<Omit<Point, "t" | "dist">> = {},
): Stream {
  const list = Array.isArray(steps) ? steps : [steps];
  const points: Point[] = [{ t: 0, dist: 0, ...extra }];
  let t = 0;
  let i = 0;
  while (t < durationS) {
    t = Math.min(durationS, t + list[i % list.length]);
    i += 1;
    points.push({ t, dist: t * speedMps, ...extra });
  }
  return streamFrom(points);
}

export function minimalParsedActivity(overrides: Partial<ParsedActivity> = {}): ParsedActivity {
  return {
    source: "fit",
    sport: "running",
    name: "Morning run",
    startedAt: "2026-11-07T04:30:00.000Z",
    utcOffsetMin: 120,
    elapsedS: 1500,
    movingS: 1500,
    distanceM: 6000,
    avgHr: null,
    maxHr: null,
    avgCadenceSpm: null,
    ascentM: null,
    descentM: null,
    calories: null,
    avgTempC: null,
    hasGps: false,
    garminDevice: null,
    garminActivityId: null,
    isRunWalk: false,
    laps: [],
    segments: [],
    stream: constantStream(4, 1500),
    watchZoneBounds: null,
    profileHints: null,
    ...overrides,
  };
}
