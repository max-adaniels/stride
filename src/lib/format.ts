const DASH = "–";

export function formatPace(secPerKm: number | null): string {
  if (secPerKm == null || !Number.isFinite(secPerKm) || secPerKm <= 0) return DASH;
  const total = Math.round(secPerKm);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")} /km`;
}

export function formatDuration(seconds: number): string {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

export function formatDistanceKm(metres: number): string {
  return `${(metres / 1000).toFixed(2)} km`;
}

export function formatHr(bpm: number | null): string {
  return bpm == null ? DASH : `${Math.round(bpm)} bpm`;
}

export function formatCadence(spm: number | null): string {
  return spm == null ? DASH : `${Math.round(spm)} spm`;
}

/** Local date and time such as "Sat 7 Nov 2026, 18:35", using the run's own UTC offset when known. */
export function formatLocalDateTime(
  startedAtIso: string,
  utcOffsetMin: number | null,
  fallbackTimeZone = "Africa/Johannesburg",
): string {
  const instant = new Date(startedAtIso);
  const useOffset = utcOffsetMin != null;
  const date = useOffset ? new Date(instant.getTime() + utcOffsetMin * 60_000) : instant;
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: useOffset ? "UTC" : fallbackTimeZone,
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}, ${hour}:${get("minute")}`;
}

/** Pace in seconds per km from speed in m/s; null when almost stationary or unknown. */
export function paceFromSpeed(mps: number | null): number | null {
  if (mps == null || !Number.isFinite(mps) || mps < 0.5) return null;
  return 1000 / mps;
}
