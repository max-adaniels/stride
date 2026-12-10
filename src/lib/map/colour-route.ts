import type { Zone } from "@/lib/hr-zones";
import { paceFromSpeed } from "@/lib/format";
import { distancePoints } from "@/lib/activity/streams";
import type { Stream } from "@/lib/activity/types";

export type ColourMode = "plain" | "pace" | "hr" | "time";

/** Start to finish: amber, teal, indigo. Distinct from the pace ramp and the zone colours. */
export const PROGRESS_STOPS: readonly [string, string, string] = ["#E0A21B", "#0B6E69", "#2B2A6B"];

function rgb(h: string): number[] {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

/** Linear in RGB between the three progress stops; fraction is clamped to 0..1. */
export function progressColour(fraction: number): string {
  const f = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const scaled = f * 2;
  const seg = Math.min(1, Math.floor(scaled));
  const local = scaled - seg;
  const a = rgb(PROGRESS_STOPS[seg]);
  const b = rgb(PROGRESS_STOPS[seg + 1]);
  return `#${a
    .map((v, c) => hex(v + (b[c] - v) * local))
    .join("")
    .toUpperCase()}`;
}

export const ZONE_COLOURS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "#9AA5B1",
  2: "#3C8DBC",
  3: "#3E9B6B",
  4: "#E0A21B",
  5: "#C8442E",
};

const SLOW = [0x2a, 0x5d, 0xa8];
const FAST = [0xc8, 0x44, 0x2e];
const NEUTRAL = "#9AA5B1";
const PLAIN = "#0B6E69";

function hex(n: number) {
  return Math.round(n).toString(16).padStart(2, "0");
}

/** Five colours from slow (blue) to fast (red). */
export const PACE_RAMP: string[] = Array.from({ length: 5 }, (_, i) => {
  const f = i / 4;
  return `#${[0, 1, 2]
    .map((c) => hex(SLOW[c] + (FAST[c] - SLOW[c]) * f))
    .join("")
    .toUpperCase()}`;
});

export type RouteFeature = {
  type: "Feature";
  properties: { colour: string; idx: number };
  geometry: { type: "LineString"; coordinates: [number, number][] };
};
export type RouteCollection = { type: "FeatureCollection"; features: RouteFeature[] };

/** One short line per pair of consecutive fixes, coloured by mode. Pairs with a missing fix are skipped. */
export function colourRoute(
  stream: Stream,
  mode: ColourMode,
  zones: Zone[] | null,
): RouteCollection {
  const pairs: {
    idx: number;
    a: [number, number];
    b: [number, number];
    pace: number | null;
    hr: number | null;
  }[] = [];
  for (let i = 0; i + 1 < stream.t.length; i++) {
    const [la, lo, lb, lp] = [stream.lat[i], stream.lng[i], stream.lat[i + 1], stream.lng[i + 1]];
    if (la == null || lo == null || lb == null || lp == null) continue;
    pairs.push({
      idx: i,
      a: [lo, la],
      b: [lp, lb],
      pace: paceFromSpeed(stream.spd[i + 1]),
      hr: stream.hr[i + 1],
    });
  }

  const paceBucket = new Map<number, number>();
  if (mode === "pace") {
    const ranked = pairs
      .filter((p) => p.pace != null)
      .sort((x, y) => (y.pace as number) - (x.pace as number));
    ranked.forEach((p, rank) =>
      paceBucket.set(p.idx, Math.min(4, Math.floor((rank / ranked.length) * 5))),
    );
  }

  const colourFor = (p: (typeof pairs)[number]): string => {
    if (mode === "plain") return PLAIN;
    if (mode === "time") {
      const total = stream.t[stream.t.length - 1] - stream.t[0];
      return progressColour(total > 0 ? (stream.t[p.idx + 1] - stream.t[0]) / total : 0);
    }
    if (mode === "pace") {
      const b = paceBucket.get(p.idx);
      return b == null ? NEUTRAL : PACE_RAMP[b];
    }
    if (p.hr == null || !zones?.length) return NEUTRAL;
    // The highest zone starting at or below the reading, so a gap between zones takes the lower one.
    const hit = [...zones].reverse().find((z) => p.hr! >= z.minBpm) ?? zones[0];
    return ZONE_COLOURS[hit.zone];
  };

  return {
    type: "FeatureCollection",
    features: pairs.map((p) => ({
      type: "Feature",
      properties: { colour: colourFor(p), idx: p.idx },
      geometry: { type: "LineString", coordinates: [p.a, p.b] },
    })),
  };
}

/** A marker for each whole kilometre, interpolated between the surrounding fixes. */
export function kmMarkers(stream: Stream): { km: number; lat: number; lng: number }[] {
  const pts = distancePoints(stream);
  const out: { km: number; lat: number; lng: number }[] = [];
  if (pts.length < 2) return out;
  const total = pts[pts.length - 1].d;
  let j = 1;
  for (let km = 1; km * 1000 <= total; km++) {
    const target = km * 1000;
    while (j < pts.length - 1 && pts[j].d < target) j++;
    const a = pts[j - 1];
    const b = pts[j];
    const [la, lo, lb, lp] = [stream.lat[a.i], stream.lng[a.i], stream.lat[b.i], stream.lng[b.i]];
    if (la == null || lo == null || lb == null || lp == null) continue;
    const f = b.d === a.d ? 0 : (target - a.d) / (b.d - a.d);
    out.push({ km, lat: la + (lb - la) * f, lng: lo + (lp - lo) * f });
  }
  return out;
}
