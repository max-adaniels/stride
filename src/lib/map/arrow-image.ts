const OUTLINE = [0x16, 0x19, 0x1d] as const;

/**
 * RGBA pixels for a right-pointing arrowhead: white fill, dark outline, transparent
 * background. Pure (no canvas) so it works in tests and can be handed to `map.addImage`.
 */
export function createArrowImage(size = 32): { width: number; height: number; data: Uint8Array } {
  const data = new Uint8Array(size * size * 4);
  const px = size / 32; // outline widths are defined at 32 px and scaled
  const tip = [size * 0.88, size * 0.5];
  const top = [size * 0.18, size * 0.14];
  const bottom = [size * 0.18, size * 0.86];
  const tri = [tip, top, bottom, tip];

  // Signed distance to the nearest edge of the (convex) triangle; positive inside.
  const edges = [0, 1, 2].map((i) => {
    const [x1, y1] = tri[i];
    const [x2, y2] = tri[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    return { x1, y1, dx: (x2 - x1) / len, dy: (y2 - y1) / len };
  });
  // The vertex order tip -> top -> bottom is anticlockwise on screen, so inside is on the
  // side where this cross product is positive.
  const sign = edges[0].dx * (bottom[1] - edges[0].y1) - edges[0].dy * (bottom[0] - edges[0].x1);
  const orient = sign >= 0 ? 1 : -1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      let d = Infinity;
      for (const e of edges) {
        d = Math.min(d, orient * (e.dx * (cy - e.y1) - e.dy * (cx - e.x1)));
      }
      const o = (y * size + x) * 4;
      if (d >= 1.5 * px) {
        data[o] = data[o + 1] = data[o + 2] = 255;
        data[o + 3] = 255;
      } else if (d >= -0.5 * px) {
        data[o] = OUTLINE[0];
        data[o + 1] = OUTLINE[1];
        data[o + 2] = OUTLINE[2];
        data[o + 3] = 255;
      }
    }
  }
  return { width: size, height: size, data };
}
