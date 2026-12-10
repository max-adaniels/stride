import { COMPARISON } from "@/lib/analysis/config";
import type { RunSummary } from "./types";

/** Moving seconds per km, walk breaks included. Null when distance or time is zero. */
export function paceOf(r: RunSummary): number | null {
  if (!(r.distanceM > 0) || !(r.movingS > 0)) return null;
  return r.movingS / (r.distanceM / 1000);
}

function withinFraction(a: number, b: number, fraction: number): boolean {
  return Math.abs(b - a) <= a * fraction + 1e-9;
}

/** Same sport, distance within 15 percent, and started strictly before the target. */
export function isSimilar(target: RunSummary, other: RunSummary): boolean {
  return (
    other.id !== target.id &&
    other.sport === target.sport &&
    Date.parse(other.startedAt) < Date.parse(target.startedAt) &&
    withinFraction(target.distanceM, other.distanceM, COMPARISON.similarDistance)
  );
}

/** Great-circle distance in metres (haversine). */
export function distanceBetweenM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

/** Similar, starting within 200 m, distance within 10 percent. Runs without a start point never match. */
export function isSameRoute(target: RunSummary, other: RunSummary): boolean {
  if (
    target.startLat == null ||
    target.startLng == null ||
    other.startLat == null ||
    other.startLng == null
  )
    return false;
  return (
    isSimilar(target, other) &&
    withinFraction(target.distanceM, other.distanceM, COMPARISON.routeDistance) &&
    distanceBetweenM(target.startLat, target.startLng, other.startLat, other.startLng) <=
      COMPARISON.routeStartM
  );
}
