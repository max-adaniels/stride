import type { RunSummary } from "./types";

/** A 5 km continuous run at 6:00 /km, HR 150, started 2026-11-01. Override any field. */
export function makeRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "run-a",
    name: "Morning run",
    startedAt: "2026-11-01T07:00:00Z",
    sport: "running",
    distanceM: 5000,
    movingS: 1800,
    avgHr: 150,
    avgCadenceSpm: 170,
    startLat: 51.5,
    startLng: -0.1,
    isRunWalk: false,
    running: null,
    ...overrides,
  };
}
