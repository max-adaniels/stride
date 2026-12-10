export type XY = { x: number; y: number | null };

/**
 * Largest-Triangle-Three-Buckets downsampling. Points whose y is null are never selected,
 * so the result has no gaps; input at or under `target` points is returned unchanged.
 */
export function lttb<T extends XY>(points: T[], target: number): T[] {
  if (points.length <= target || target < 3) return points;
  const valid = points.filter((p) => p.y !== null);
  if (valid.length <= target) return valid;

  const out: T[] = [valid[0]];
  const bucket = (valid.length - 2) / (target - 2);
  let a = 0;
  for (let i = 0; i < target - 2; i++) {
    const start = Math.floor((i + 1) * bucket) + 1;
    const end = Math.min(Math.floor((i + 2) * bucket) + 1, valid.length);
    const nextStart = end;
    const nextEnd = Math.min(Math.floor((i + 3) * bucket) + 1, valid.length);
    let avgX = 0;
    let avgY = 0;
    const nextLen = Math.max(nextEnd - nextStart, 1);
    for (let j = nextStart; j < nextStart + nextLen; j++) {
      const p = valid[Math.min(j, valid.length - 1)];
      avgX += p.x;
      avgY += p.y as number;
    }
    avgX /= nextLen;
    avgY /= nextLen;

    let best = -1;
    let bestIdx = start;
    for (let j = start; j < end; j++) {
      const area = Math.abs(
        (valid[a].x - avgX) * ((valid[j].y as number) - (valid[a].y as number)) -
          (valid[a].x - valid[j].x) * (avgY - (valid[a].y as number)),
      );
      if (area > best) {
        best = area;
        bestIdx = j;
      }
    }
    out.push(valid[bestIdx]);
    a = bestIdx;
  }
  out.push(valid[valid.length - 1]);
  return out;
}
