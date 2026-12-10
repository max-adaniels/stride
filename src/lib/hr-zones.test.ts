import { describe, expect, it } from "vitest";
import { computeZones, estimateMaxHr } from "./hr-zones";

const ranges = (zones: ReturnType<typeof computeZones>) =>
  zones?.map((z) => `${z.label} ${z.minBpm}-${z.maxBpm}`);

describe("estimateMaxHr", () => {
  it("is 208 - 0.7 x age, rounded", () => {
    expect(estimateMaxHr(1990, new Date("2026-06-01"))).toBe(183);
  });
});

describe("computeZones (Match my watch)", () => {
  it("uses 50-100% of max in 10% steps when no bounds are stored", () => {
    expect(ranges(computeZones({ method: "watch", maxHr: 207 }))).toEqual([
      "Z1 104-123",
      "Z2 124-144",
      "Z3 145-165",
      "Z4 166-185",
      "Z5 186-207",
    ]);
  });

  it("uses the watch's stored bounds as zone edges", () => {
    const zones = computeZones({
      method: "watch",
      maxHr: 207,
      watchBounds: [104, 124, 145, 166, 186, 207],
    });
    expect(ranges(zones)).toEqual([
      "Z1 104-123",
      "Z2 124-144",
      "Z3 145-165",
      "Z4 166-185",
      "Z5 186-207",
    ]);
    expect(
      ranges(
        computeZones({
          method: "watch",
          maxHr: 207,
          watchBounds: [100, 120, 140, 160, 180, 200],
        }),
      ),
    ).toEqual(["Z1 100-119", "Z2 120-139", "Z3 140-159", "Z4 160-179", "Z5 180-200"]);
  });

  it("ignores bounds of the wrong length or not ascending", () => {
    const fallback = ranges(computeZones({ method: "watch", maxHr: 207 }));
    expect(
      ranges(computeZones({ method: "watch", maxHr: 207, watchBounds: [104, 124, 145, 166, 186] })),
    ).toEqual(fallback);
    expect(
      ranges(
        computeZones({
          method: "watch",
          maxHr: 207,
          watchBounds: [104, 124, 124, 166, 186, 207],
        }),
      ),
    ).toEqual(fallback);
  });
});

describe("computeZones (Heart-rate reserve)", () => {
  it("uses resting + percent x (max - resting)", () => {
    expect(ranges(computeZones({ method: "reserve", maxHr: 190, restingHr: 50 }))).toEqual([
      "Z1 120-133",
      "Z2 134-147",
      "Z3 148-161",
      "Z4 162-175",
      "Z5 176-190",
    ]);
  });

  it("returns null when resting heart rate is missing", () => {
    expect(computeZones({ method: "reserve", maxHr: 190, restingHr: null })).toBeNull();
  });
});
