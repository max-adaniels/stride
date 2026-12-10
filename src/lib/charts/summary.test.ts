import { describe, expect, it } from "vitest";
import type { ChartPoint } from "./series";
import { describeSeries } from "./summary";

const p = (distM: number, pace: number | null, hr: number | null = null): ChartPoint => ({
  distM,
  t: distM / 3,
  pace,
  hr,
  alt: null,
  cad: null,
  lat: null,
  lng: null,
});

describe("describeSeries", () => {
  it("describes pace range and the slowest point", () => {
    const pts = [p(0, 310), p(3000, 330), p(7200, 365), p(9000, 320)];
    expect(describeSeries(pts, "pace", "Pace")).toBe(
      "Pace ranged from 5:10 to 6:05 per km; slowest at km 7.2",
    );
  });

  it("describes heart rate", () => {
    const pts = [p(0, null, 120), p(5000, null, 176)];
    expect(describeSeries(pts, "hr", "Heart rate")).toBe(
      "Heart rate ranged from 120 to 176 bpm; highest at km 5.0",
    );
  });

  it("says when nothing was recorded", () => {
    expect(describeSeries([p(0, null)], "pace", "pace")).toBe("No pace data recorded");
    expect(describeSeries([], "hr", "heart rate")).toBe("No heart rate data recorded");
  });
});
