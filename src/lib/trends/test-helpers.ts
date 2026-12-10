import type { TrendRun } from "./types";

let n = 0;

/** A 5 km continuous run at 6:00 /km, HR 150, on 2026-11-02 (a Monday) at 07:00 UTC. */
export function makeTrendRun(overrides: Partial<TrendRun> = {}): TrendRun {
  n += 1;
  return {
    id: `run-${n}`,
    name: "Morning run",
    startedAt: "2026-11-02T07:00:00Z",
    distanceM: 5000,
    movingS: 1800,
    avgHr: 150,
    zoneSeconds: [600, 600, 300, 300, 0],
    isRunWalk: false,
    running: null,
    ...overrides,
  };
}

/** A run on a given local date (Africa/Johannesburg, UTC+2) at 07:00 local. */
export function runOn(date: string, overrides: Partial<TrendRun> = {}): TrendRun {
  return makeTrendRun({ startedAt: `${date}T05:00:00Z`, ...overrides });
}
