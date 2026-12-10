export type DuplicateCandidate = {
  id: string;
  file_sha256: string | null;
  garmin_activity_id: number | null;
  started_at: string;
  moving_s: number;
};

type Probe = {
  fileSha256: string;
  garminActivityId: number | null;
  startedAt: string;
  movingS: number;
};

const WINDOW_S = 5;

/** PostgREST `or` filter that narrows the user's activities to possible duplicates (all values are server-validated). */
export function duplicateFilter(a: Probe): string {
  const start = Date.parse(a.startedAt);
  const lo = new Date(start - WINDOW_S * 1000).toISOString();
  const hi = new Date(start + WINDOW_S * 1000).toISOString();
  const parts = [`file_sha256.eq.${a.fileSha256}`];
  if (a.garminActivityId != null) parts.push(`garmin_activity_id.eq.${a.garminActivityId}`);
  parts.push(`and(started_at.gte.${lo},started_at.lte.${hi})`);
  return parts.join(",");
}

/** Why the activity counts as already imported, in priority order, or null. */
export function classifyDuplicate(rows: DuplicateCandidate[], a: Probe): string | null {
  if (rows.some((r) => r.file_sha256 === a.fileSha256)) return "same file";
  if (a.garminActivityId != null && rows.some((r) => r.garmin_activity_id === a.garminActivityId)) {
    return "same Garmin activity";
  }
  const start = Date.parse(a.startedAt);
  const near = rows.some(
    (r) =>
      Math.abs(Date.parse(r.started_at) - start) <= WINDOW_S * 1000 &&
      Math.abs(r.moving_s - a.movingS) <= WINDOW_S,
  );
  return near ? "same start time and duration" : null;
}
