type Position = number[];
type LineFeature = { geometry: { type: "LineString"; coordinates: Position[] } };
type Collection<F> = { type: "FeatureCollection"; features: F[] };

const segment = (a: Position, b: Position) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * The route drawn from its start up to `fraction` of its length, for the draw-in animation.
 * Lengths are in plain coordinate units: close enough on the scale of one run.
 */
export function partialCollection<F extends LineFeature>(
  collection: Collection<F>,
  fraction: number,
): Collection<F> {
  if (fraction >= 1) return collection;
  const lengths = collection.features.map((f) =>
    f.geometry.coordinates.reduce((sum, p, i, all) => (i ? sum + segment(all[i - 1], p) : 0), 0),
  );
  let left = lengths.reduce((a, b) => a + b, 0) * Math.max(0, fraction);
  const features: F[] = [];
  for (const [i, feature] of collection.features.entries()) {
    if (left <= 0) break;
    if (lengths[i] <= left) {
      features.push(feature);
      left -= lengths[i];
      continue;
    }
    const coords = feature.geometry.coordinates;
    const cut: Position[] = [coords[0]];
    for (let j = 1; j < coords.length && left > 0; j++) {
      const d = segment(coords[j - 1], coords[j]);
      if (d <= left) {
        cut.push(coords[j]);
        left -= d;
      } else {
        const k = left / d;
        cut.push([
          coords[j - 1][0] + (coords[j][0] - coords[j - 1][0]) * k,
          coords[j - 1][1] + (coords[j][1] - coords[j - 1][1]) * k,
        ]);
        left = 0;
      }
    }
    features.push({ ...feature, geometry: { ...feature.geometry, coordinates: cut } });
    break;
  }
  return { ...collection, features };
}
