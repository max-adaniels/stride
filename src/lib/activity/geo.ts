/** Great-circle distance in metres between two points given in degrees. */
export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Total climb and descent from a series of altitudes (nulls skipped); null when fewer than two readings. */
export function ascentDescent(alts: (number | null)[]): { ascent: number; descent: number } | null {
  const v = alts.filter((a): a is number => a != null);
  if (v.length < 2) return null;
  let ascent = 0;
  let descent = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    if (d > 0) ascent += d;
    else descent -= d;
  }
  return { ascent, descent };
}

export function mean(values: (number | null)[]): number | null {
  const v = values.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
