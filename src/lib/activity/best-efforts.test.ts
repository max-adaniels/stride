import { describe, expect, it } from "vitest";
import { computeBestEfforts } from "./best-efforts";
import { constantStream, streamFrom } from "./test-helpers";

const get = (list: ReturnType<typeof computeBestEfforts>, label: string) =>
  list.find((b) => b.label === label);

describe("computeBestEfforts", () => {
  it("finds the fastest kilometre window, not the first one", () => {
    const s = streamFrom([
      { t: 0, dist: 0 },
      { t: 300, dist: 1000 },
      { t: 540, dist: 2000 },
      { t: 840, dist: 3000 },
    ]);
    const best = computeBestEfforts(s);
    expect(get(best, "1km")?.valueS).toBeCloseTo(240, 1);
    expect(get(best, "5km")).toBeUndefined();
    expect(get(best, "longest")?.valueM).toBe(3000);
  });

  it("times 5 km at 1250 s for 6000 m at 4 m/s", () => {
    const best = computeBestEfforts(constantStream(4, 1500));
    expect(get(best, "5km")?.valueS).toBeCloseTo(1250, 1);
    expect(get(best, "1mi")?.valueS).toBeCloseTo(1609.344 / 4, 1);
    expect(get(best, "10km")).toBeUndefined();
    expect(get(best, "longest")?.valueM).toBe(6000);
  });

  it("reports only 'longest' for a run shorter than 1 km", () => {
    const best = computeBestEfforts(constantStream(4, 100));
    expect(best.map((b) => b.label)).toEqual(["longest"]);
  });

  it("returns nothing for a stream without distance progress", () => {
    expect(
      computeBestEfforts(
        streamFrom([
          { t: 0, dist: 0 },
          { t: 60, dist: 0 },
        ]),
      ),
    ).toEqual([]);
  });
});
