/**
 * SVG polyline `points` for a route thumbnail, one string per piece (pieces are the parts of the
 * route outside the owner's privacy zones), all fitted into one box. Null when there is no usable
 * route.
 */
export function routeThumbPath(
  pieces: [number, number][][],
  width = 96,
  height = 64,
  pad = 4,
): string[] | null {
  const parts = pieces
    .map((p) => p.filter((c) => Number.isFinite(c[0]) && Number.isFinite(c[1])))
    .filter((p) => p.length >= 2);
  if (parts.length === 0) return null;

  const all = parts.flat();
  const midLat = all.reduce((a, p) => a + p[1], 0) / all.length;
  const k = Math.cos((midLat * Math.PI) / 180);
  const xs = all.map(([lng]) => lng * k);
  const ys = all.map(([, lat]) => lat);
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
  return parts.map((p) =>
    p
      .map(([lng, lat]) => {
        const x = offX + (lng * k - minX) * scale;
        const y = offY + (spanY - (lat - minY)) * scale;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" "),
  );
}
