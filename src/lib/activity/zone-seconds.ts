import type { Zone } from "../hr-zones";
import type { Stream } from "./types";

const MAX_INTERVAL_S = 60;

/**
 * Seconds in Z1..Z5. Each interval between two samples counts toward the zone of the earlier
 * sample's heart rate; intervals over 60 s (auto-pause) and samples without heart rate are skipped.
 */
export function computeZoneSeconds(s: Stream, zones: Zone[]): number[] {
  const out = [0, 0, 0, 0, 0];
  for (let i = 0; i + 1 < s.t.length; i++) {
    const hr = s.hr[i];
    const dt = s.t[i + 1] - s.t[i];
    if (hr == null || dt <= 0 || dt > MAX_INTERVAL_S) continue;
    let z = zones.findIndex((zone) => hr <= zone.maxBpm);
    if (z === -1) z = 4;
    out[z] += dt;
  }
  return out;
}
