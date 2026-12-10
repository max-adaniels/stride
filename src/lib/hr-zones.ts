export type ZoneMethod = "watch" | "reserve";

export type Zone = {
  zone: 1 | 2 | 3 | 4 | 5;
  label: "Z1" | "Z2" | "Z3" | "Z4" | "Z5";
  minBpm: number;
  maxBpm: number;
};

const ZONE_FRACTIONS = [0.5, 0.6, 0.7, 0.8, 0.9, 1.0] as const;
const ZONE_NUMBERS = [1, 2, 3, 4, 5] as const;

/** Estimated maximum heart rate: 208 - 0.7 x age, where age is whole years by calendar year. */
export function estimateMaxHr(birthYear: number, now: Date = new Date()): number {
  const age = now.getFullYear() - birthYear;
  return Math.round(208 - 0.7 * age);
}

function validWatchBounds(bounds: number[] | null | undefined): bounds is number[] {
  return (
    Array.isArray(bounds) &&
    bounds.length === 6 &&
    bounds.every((b) => Number.isFinite(b)) &&
    bounds.every((b, i) => i === 0 || b > bounds[i - 1])
  );
}

/**
 * Five heart-rate zones as bpm ranges. Zone edges are six boundaries; each zone runs from its
 * lower edge to one below the next edge (Z5 runs to the top edge).
 * - "watch": the watch's stored bounds when valid, otherwise 50-100% of max in 10% steps.
 * - "reserve": resting + fraction x (max - resting); null when resting heart rate is missing.
 */
export function computeZones(input: {
  method: ZoneMethod;
  maxHr: number;
  restingHr?: number | null;
  watchBounds?: number[] | null;
}): Zone[] | null {
  const { method, maxHr, restingHr, watchBounds } = input;
  let edges: number[];

  if (method === "reserve") {
    if (restingHr == null) return null;
    edges = ZONE_FRACTIONS.map((f) => Math.round(restingHr + f * (maxHr - restingHr)));
  } else if (validWatchBounds(watchBounds)) {
    edges = watchBounds;
  } else {
    edges = ZONE_FRACTIONS.map((f) => Math.round(maxHr * f));
  }

  return ZONE_NUMBERS.map((zone, i) => ({
    zone,
    label: `Z${zone}` as Zone["label"],
    minBpm: edges[i],
    maxBpm: zone === 5 ? edges[5] : edges[i + 1] - 1,
  }));
}
