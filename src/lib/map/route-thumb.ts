/** SVG polyline `points` for a route thumbnail, or null when there is no usable route. */
export function routeThumbPath(route: unknown, width = 96, height = 64, pad = 4): string | null {
  const coords = (route as { type?: string; coordinates?: unknown } | null)?.coordinates;
  if ((route as { type?: string } | null)?.type !== "LineString" || !Array.isArray(coords)) {
    return null;
  }
  const pts = coords.filter(
    (c): c is [number, number] =>
      Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]),
  );
  if (pts.length < 2) return null;

  const midLat = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xy = pts.map(([lng, lat]) => [lng * k, lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX;
  const spanY = Math.max(...ys) - minY;
  const innerW = width - 2 * pad;
  const innerH = height - 2 * pad;
  const scale = Math.min(
    spanX > 0 ? innerW / spanX : Infinity,
    spanY > 0 ? innerH / spanY : Infinity,
  );
  if (!Number.isFinite(scale)) return null;

  const offX = pad + (innerW - spanX * scale) / 2;
  const offY = pad + (innerH - spanY * scale) / 2;
  return xy
    .map(
      ([x, y]) =>
        `${(offX + (x - minX) * scale).toFixed(1)},${(offY + (spanY - (y - minY)) * scale).toFixed(1)}`,
    )
    .join(" ");
}
