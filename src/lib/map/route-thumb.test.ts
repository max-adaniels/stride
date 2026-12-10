import { describe, expect, it } from "vitest";
import { routeThumbPath } from "./route-thumb";

const xy = (path: string) => path.split(" ").map((p) => p.split(",").map(Number));

describe("routeThumbPath", () => {
  it("returns null for no pieces or no usable points", () => {
    expect(routeThumbPath([])).toBeNull();
    expect(routeThumbPath([[[28, -26]]])).toBeNull();
  });

  it("fits inside the box minus padding", () => {
    const [path] = routeThumbPath([
      [
        [28, -26],
        [28.02, -26.005],
        [28.04, -26],
      ],
    ])!;
    for (const [x, y] of xy(path)) {
      expect(x).toBeGreaterThanOrEqual(4);
      expect(x).toBeLessThanOrEqual(92);
      expect(y).toBeGreaterThanOrEqual(4);
      expect(y).toBeLessThanOrEqual(60);
    }
  });

  it("handles a perfectly straight east-west line", () => {
    const paths = routeThumbPath([
      [
        [28, -26],
        [28.05, -26],
      ],
    ])!;
    expect(paths).toHaveLength(1);
    expect(paths[0].split(" ")).toHaveLength(2);
    expect(paths[0]).not.toContain("NaN");
  });

  it("draws one path per piece and fits all pieces in one box", () => {
    const paths = routeThumbPath([
      [
        [28, -26],
        [28.01, -26],
      ],
      [
        [28.03, -26],
        [28.04, -26.01],
      ],
    ])!;
    expect(paths).toHaveLength(2);
    const [a, b] = paths.map(xy);
    expect(a[0][0]).toBeCloseTo(4, 0); // the west end of the first piece is the box's west edge
    expect(b[1][0]).toBeCloseTo(92, 0); // the east end of the second is its east edge
    expect(b[0][0]).toBeGreaterThan(a[1][0]); // the gap between them stays
  });
});
