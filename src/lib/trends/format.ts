import type { BucketUnit } from "./types";

/** "9 Nov" for a week, "Nov 2026" for a month. */
export function bucketLabel(start: string, unit: BucketUnit): string {
  return new Date(`${start}T00:00:00Z`).toLocaleDateString("en-GB", {
    ...(unit === "week" ? { day: "numeric", month: "short" } : { month: "short", year: "numeric" }),
    timeZone: "UTC",
  });
}

/** "Tue 1 Dec" for an instant, in the owner's time zone. */
export function dayLabel(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone,
  });
}

/** Kilometres with one decimal: "12.4 km". */
export function km(metres: number): string {
  return `${(metres / 1000).toFixed(1)} km`;
}
