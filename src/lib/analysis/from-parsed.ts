import type { RunType } from "@/lib/activities/filters";
import type { Derived } from "@/lib/activity/derive";
import type { ParsedActivity } from "@/lib/activity/types";
import { computeZones } from "@/lib/hr-zones";
import type { AnalysisInput } from "./types";

/** Maps a parsed file and its derived values to the engine input (used by tests and the script). */
export function inputFromParsed(
  parsed: ParsedActivity,
  derived: Derived,
  opts: { runType: RunType | null; maxHr: number | null },
): AnalysisInput {
  return {
    sport: parsed.sport,
    runType: opts.runType,
    source: parsed.source,
    distanceM: parsed.distanceM,
    movingS: parsed.movingS,
    isRunWalk: parsed.isRunWalk,
    hasGps: parsed.hasGps,
    segments: parsed.segments.map((s) => ({
      kind: s.kind,
      startOffsetS: s.startOffsetS,
      durationS: s.durationS,
      distanceM: s.distanceM,
      avgHr: s.avgHr,
      avgCadenceSpm: s.avgCadenceSpm,
    })),
    splits: derived.splits.map((s) => ({
      distanceM: s.distanceM,
      durationS: s.durationS,
      paceSPerKm: s.paceSPerKm,
      elevationChangeM: s.elevationChangeM,
    })),
    stream: parsed.stream,
    zones: opts.maxHr != null ? computeZones({ method: "watch", maxHr: opts.maxHr }) : null,
    maxHr: opts.maxHr,
    comparison: null,
  };
}
