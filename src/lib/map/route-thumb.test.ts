import { describe, expect, it } from "vitest";
import { routeThumbPath } from "./route-thumb";

const line = (coordinates: [number, number][]) => ({ type: "LineString", coordinates });

describe("routeThumbPath", () => {
  it("returns null for missing or too-short routes", () => {
    expect(routeThumbPath(null)).toBeNull();
    expect(routeThumbPath({})).toBeNull();
    expect(routeThumbPath(line([[28, -26]]))).toBeNull();
  });

  it("fits inside the box minus padding", () => {
    const path = routeThumbPath(
      line([
        [28, -26],
        [28.02, -26.005],
        [28.04, -26],
      ]),
    )!;
    const pts = path.split(" ").map((p) => p.split(",").map(Number));
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(4);
      expect(x).toBeLessThanOrEqual(92);
      expect(y).toBeGreaterThanOrEqual(4);
      expect(y).toBeLessThanOrEqual(60);
    }
  });

  it("handles a perfectly straight east-west line", () => {
    const path = routeThumbPath(
      line([
        [28, -26],
        [28.05, -26],
      ]),
    )!;
    expect(path.split(" ")).toHaveLength(2);
    expect(path).not.toContain("NaN");
  });
});
