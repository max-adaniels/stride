import { describe, expect, it } from "vitest";
import { computeZones } from "../hr-zones";
import { computeZoneSeconds } from "./zone-seconds";
import { streamFrom } from "./test-helpers";

const zones = computeZones({
  method: "watch",
  maxHr: 207,
  watchBounds: [104, 124, 145, 166, 186, 207],
})!;

const two = (hr: number | null) =>
  streamFrom([
    { t: 0, dist: 0, hr },
    { t: 10, dist: 30, hr },
  ]);

describe("computeZoneSeconds", () => {
  it("puts 10 s at 130 bpm in Z2", () => {
    expect(computeZoneSeconds(two(130), zones)).toEqual([0, 10, 0, 0, 0]);
  });
  it("counts heart rate below Z1 as Z1 and above Z5 as Z5", () => {
    expect(computeZoneSeconds(two(90), zones)).toEqual([10, 0, 0, 0, 0]);
    expect(computeZoneSeconds(two(210), zones)).toEqual([0, 0, 0, 0, 10]);
  });
  it("skips intervals whose heart rate is missing", () => {
    expect(computeZoneSeconds(two(null), zones)).toEqual([0, 0, 0, 0, 0]);
  });
  it("attributes each interval to the earlier sample", () => {
    const s = streamFrom([
      { t: 0, dist: 0, hr: 130 },
      { t: 4, dist: 12, hr: 170 },
      { t: 20, dist: 60, hr: 170 },
    ]);
    expect(computeZoneSeconds(s, zones)).toEqual([0, 4, 0, 16, 0]);
  });
  it("ignores intervals longer than 60 s (auto-pause gaps)", () => {
    const s = streamFrom([
      { t: 0, dist: 0, hr: 130 },
      { t: 300, dist: 100, hr: 130 },
    ]);
    expect(computeZoneSeconds(s, zones)).toEqual([0, 0, 0, 0, 0]);
  });
});
