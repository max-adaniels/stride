import type { Stream } from "@/lib/activity/types";
import type { AnalysisInput, AnalysisSegment } from "./types";

export function makeInput(overrides: Partial<AnalysisInput> = {}): AnalysisInput {
  return {
    sport: "running",
    runType: null,
    source: "fit",
    distanceM: 5000,
    movingS: 1800,
    isRunWalk: false,
    hasGps: true,
    segments: [],
    splits: [],
    stream: null,
    zones: null,
    maxHr: null,
    comparison: null,
    ...overrides,
  };
}

export function seg(
  kind: AnalysisSegment["kind"],
  startOffsetS: number,
  durationS: number,
  distanceM = 0,
): AnalysisSegment {
  return { kind, startOffsetS, durationS, distanceM, avgHr: null, avgCadenceSpm: null };
}

/** 5 km at 6:00 /km sampled every 10 s, with a 180 s stand-still once stopAtM metres are covered. */
export function stoppedRunStream(stopAtM: number): Stream {
  const t: number[] = [];
  const dist: number[] = [];
  let clock = 0;
  let stopped = false;
  for (let i = 0; i <= 180; i++) {
    const d = (i * 5000) / 180;
    if (!stopped && d >= stopAtM) {
      stopped = true;
      for (let k = 0; k < 18; k++) {
        t.push(clock);
        dist.push(d);
        clock += 10;
      }
    }
    t.push(clock);
    dist.push(d);
    clock += 10;
  }
  const blank = t.map(() => null);
  return { t, dist, lat: blank, lng: blank, alt: blank, hr: blank, cad: blank, spd: blank };
}
