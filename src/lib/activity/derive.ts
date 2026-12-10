import { computeZones, type Zone, type ZoneMethod } from "../hr-zones";
import { resolveMaxHr } from "../profile";
import { computeBestEfforts, type BestEffort } from "./best-efforts";
import { simplifyRoute, type LineString } from "./route";
import { computeSplits, type Split } from "./splits";
import type { ParsedActivity } from "./types";
import { computeZoneSeconds } from "./zone-seconds";

export type DeriveProfile = {
  maxHr: number | null;
  restingHr: number | null;
  zoneMethod: ZoneMethod;
  birthYear: number | null;
  watchBounds: number[] | null;
};

export type Derived = {
  splits: Split[];
  bestEfforts: BestEffort[];
  hrZoneSeconds: number[] | null;
  route: LineString | null;
  startLat: number | null;
  startLng: number | null;
};

function zonesFor(p: DeriveProfile): Zone[] | null {
  const max = resolveMaxHr({ max_hr: p.maxHr, birth_year: p.birthYear }).value;
  if (p.zoneMethod === "reserve" && max != null && p.restingHr != null) {
    const z = computeZones({ method: "reserve", maxHr: max, restingHr: p.restingHr });
    if (z) return z;
  }
  if (max == null) return null;
  return computeZones({ method: "watch", maxHr: max, watchBounds: p.watchBounds });
}

/** Everything the server computes from a normalised activity before storing it. */
export function deriveActivity(a: ParsedActivity, profile: DeriveProfile): Derived {
  const s = a.stream;
  if (!s) {
    return {
      splits: [],
      bestEfforts: [],
      hrZoneSeconds: null,
      route: null,
      startLat: null,
      startLng: null,
    };
  }
  const zones = s.hr.some((h) => h != null) ? zonesFor(profile) : null;
  const first = s.lat.findIndex((lat, i) => lat != null && s.lng[i] != null);
  return {
    splits: computeSplits(s),
    bestEfforts: computeBestEfforts(s),
    hrZoneSeconds: zones ? computeZoneSeconds(s, zones) : null,
    route: simplifyRoute(s),
    startLat: first === -1 ? null : s.lat[first],
    startLng: first === -1 ? null : s.lng[first],
  };
}
