import { describe, expect, it } from "vitest";
import { simplifyRoute } from "./route";
import { streamFrom } from "./test-helpers";

const wiggle = (n: number) =>
  streamFrom(
    Array.from({ length: n }, (_, i) => ({
      t: i * 5,
      dist: i * 10,
      lat: -26.2 + i * 0.0001,
      lng: 28.0 + Math.sin(i / 7) * 0.001 + i * 0.00005,
    })),
  );

describe("simplifyRoute", () => {
  it("keeps at most 200 points and the first and last", () => {
    const s = wiggle(546);
    const r = simplifyRoute(s)!;
    expect(r.type).toBe("LineString");
    expect(r.coordinates.length).toBeLessThanOrEqual(200);
    expect(r.coordinates.length).toBeGreaterThan(10);
    expect(r.coordinates[0]).toEqual([s.lng[0], s.lat[0]]);
    expect(r.coordinates.at(-1)).toEqual([s.lng.at(-1), s.lat.at(-1)]);
  });
  it("returns short routes unchanged", () => {
    expect(simplifyRoute(wiggle(5))!.coordinates).toHaveLength(5);
  });
  it("returns null when there is no GPS", () => {
    expect(
      simplifyRoute(
        streamFrom([
          { t: 0, dist: 0 },
          { t: 5, dist: 10 },
        ]),
      ),
    ).toBeNull();
  });
  it("ignores samples without a position", () => {
    const s = wiggle(10);
    s.lat[3] = null;
    s.lng[3] = null;
    expect(simplifyRoute(s)!.coordinates).toHaveLength(9);
  });
});
