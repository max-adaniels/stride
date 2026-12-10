import { capSamples, distancePoints } from "@/lib/activity/streams";
import type { Stream } from "@/lib/activity/types";
import type { Zone } from "@/lib/hr-zones";
import { colourRoute, kmMarkers } from "./colour-route";
import { insideAnyZone, maskStream, type PrivacyZone } from "./privacy";

export type RouteMapFeature = {
  type: "Feature";
  properties: { plain: string; pace: string; hr: string; time: string; km: number };
  geometry: { type: "LineString"; coordinates: [number, number][] };
};

export type RouteMapData = {
  collection: { type: "FeatureCollection"; features: RouteMapFeature[] };
  bounds: [[number, number], [number, number]];
  start: { lat: number; lng: number };
  finish: { lat: number; lng: number };
  kmMarkers: { km: number; lat: number; lng: number }[];
  samples: { distM: number; lat: number; lng: number }[];
  hasHr: boolean;
  /** Bounding box of each kilometre's features; no entry for km 0 (unknown). */
  kmBounds: Record<number, [[number, number], [number, number]]>;
  /**
   * Contiguous pieces of the route (at least 2 points each), broken wherever a pair was
   * skipped and wherever the kilometre changes (the boundary point is repeated).
   */
  lines: { km: number; coordinates: [number, number][] }[];
};

const MAX_KM_MARKERS = 40;

/**
 * Everything the route map needs, thinned on the server so a 3-hour run sends well under
 * a megabyte to the browser. Each feature carries its colour for all three modes.
 */
export function buildRouteMapData(
  stream: Stream,
  zones: Zone[] | null,
  maxSamples = 1500,
  privacyZones: PrivacyZone[] = [],
): RouteMapData | null {
  // Hidden after thinning, so thinning can never bridge a zone; every marker, sample and bound
  // below comes from the masked stream only.
  const s = maskStream(capSamples(stream, maxSamples), privacyZones);
  const plain = colourRoute(s, "plain", zones);
  if (plain.features.length === 0) return null;
  const pace = colourRoute(s, "pace", zones);
  const hr = colourRoute(s, "hr", zones);

  const time = colourRoute(s, "time", zones);

  const features: RouteMapFeature[] = plain.features.map((f, i) => {
    const d = s.dist[f.properties.idx + 1];
    return {
      type: "Feature",
      properties: {
        plain: f.properties.colour,
        pace: pace.features[i].properties.colour,
        hr: hr.features[i].properties.colour,
        time: time.features[i].properties.colour,
        km: d == null ? 0 : Math.max(1, Math.ceil(d / 1000)),
      },
      geometry: f.geometry,
    };
  });

  const kmBounds: RouteMapData["kmBounds"] = {};
  for (const f of features) {
    const km = f.properties.km;
    if (km === 0) continue;
    const box = (kmBounds[km] ??= [
      [Infinity, Infinity],
      [-Infinity, -Infinity],
    ]);
    for (const [lng, lat] of f.geometry.coordinates) {
      box[0][0] = Math.min(box[0][0], lng);
      box[0][1] = Math.min(box[0][1], lat);
      box[1][0] = Math.max(box[1][0], lng);
      box[1][1] = Math.max(box[1][1], lat);
    }
  }

  const lines: RouteMapData["lines"] = [];
  let prevIdx = -2;
  plain.features.forEach((f, i) => {
    const [a, b] = f.geometry.coordinates;
    const km = features[i].properties.km;
    const cur = lines[lines.length - 1];
    if (cur && f.properties.idx === prevIdx + 1 && cur.km === km) cur.coordinates.push(b);
    else lines.push({ km, coordinates: [a, b] });
    prevIdx = f.properties.idx;
  });

  const first = features[0].geometry.coordinates[0];
  const last = features[features.length - 1].geometry.coordinates[1];
  let [minLng, minLat, maxLng, maxLat] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const f of features) {
    for (const [lng, lat] of f.geometry.coordinates) {
      minLng = Math.min(minLng, lng);
      maxLng = Math.max(maxLng, lng);
      minLat = Math.min(minLat, lat);
      maxLat = Math.max(maxLat, lat);
    }
  }

  const samples = distancePoints(s)
    .map(({ i, d }) => ({ distM: d, lat: s.lat[i], lng: s.lng[i] }))
    .filter(
      (p): p is { distM: number; lat: number; lng: number } => p.lat != null && p.lng != null,
    );

  // A marker is placed on the straight line between two fixes with a distance, which can cross a
  // zone when a distance is missing inside it, so markers inside a zone are dropped as well.
  const allKm = kmMarkers(maskStream(stream, privacyZones)).filter(
    (m) => !insideAnyZone(m.lat, m.lng, privacyZones),
  );
  const step = Math.ceil(allKm.length / MAX_KM_MARKERS) || 1;

  return {
    collection: { type: "FeatureCollection", features },
    bounds: [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    start: { lat: first[1], lng: first[0] },
    finish: { lat: last[1], lng: last[0] },
    kmMarkers: allKm.filter((_, i) => i % step === 0),
    samples,
    hasHr: s.hr.some((v) => v != null),
    kmBounds,
    lines,
  };
}
