import { describe, expect, it } from "vitest";
import type { Stream } from "@/lib/activity/types";
import {
  colourRoute,
  kmMarkers,
  PROGRESS_STOPS,
  progressColour,
  ZONE_COLOURS,
} from "./colour-route";

function stream(n: number, over: Partial<Stream> = {}): Stream {
  const idx = Array.from({ length: n }, (_, i) => i);
  return {
    t: idx.map((i) => i * 10),
    lat: idx.map((i) => -26 + i * 0.0001),
    lng: idx.map((i) => 28 + i * 0.0001),
    dist: idx.map((i) => i * 500),
    alt: idx.map(() => null),
    hr: idx.map((i) => 100 + i * 20),
    cad: idx.map(() => null),
    spd: idx.map((i) => 2 + i * 0.5),
    ...over,
  };
}

describe("colourRoute", () => {
  it("never joins across a gap in coordinates", () => {
    const s = stream(5);
    s.lat[2] = null;
    const fc = colourRoute(s, "plain", null);
    expect(fc.features.map((f) => f.properties.idx)).toEqual([0, 3]);
  });

  it("colours by heart-rate zone", () => {
    const s = stream(2, { hr: [150, 150] });
    const zones = [{ zone: 3 as const, label: "Z3" as const, minBpm: 140, maxBpm: 159 }];
    const fc = colourRoute(s, "hr", zones);
    expect(fc.features[0].properties.colour).toBe(ZONE_COLOURS[3]);
    expect(ZONE_COLOURS[3]).toBe("#3E9B6B");
  });

  it("colours a reading that falls in a gap between zones as the zone below, not Z5", () => {
    const s = stream(2, { hr: [140, 140] });
    const zones = [
      { zone: 1 as const, label: "Z1" as const, minBpm: 100, maxBpm: 119 },
      { zone: 2 as const, label: "Z2" as const, minBpm: 120, maxBpm: 139 },
      { zone: 3 as const, label: "Z3" as const, minBpm: 141, maxBpm: 160 },
      { zone: 4 as const, label: "Z4" as const, minBpm: 161, maxBpm: 180 },
      { zone: 5 as const, label: "Z5" as const, minBpm: 181, maxBpm: 200 },
    ];
    expect(colourRoute(s, "hr", zones).features[0].properties.colour).toBe(ZONE_COLOURS[2]);
  });

  it("uses the slow end for the slowest pace and the fast end for the fastest", () => {
    const fc = colourRoute(stream(6), "pace", null);
    const colours = fc.features.map((f) => f.properties.colour);
    expect(colours[0]).toBe("#2A5DA8");
    expect(colours[colours.length - 1]).toBe("#C8442E");
  });
});

describe("progressColour", () => {
  it("hits the three stops and clamps outside 0..1", () => {
    expect(PROGRESS_STOPS).toEqual(["#E0A21B", "#0B6E69", "#2B2A6B"]);
    expect(progressColour(0)).toBe("#E0A21B");
    expect(progressColour(0.5)).toBe("#0B6E69");
    expect(progressColour(1)).toBe("#2B2A6B");
    expect(progressColour(-1)).toBe("#E0A21B");
    expect(progressColour(2)).toBe("#2B2A6B");
  });

  it("blends linearly between stops", () => {
    const c = progressColour(0.25);
    expect(c).toMatch(/^#[0-9A-F]{6}$/);
    expect(c).toBe("#768842");
  });
});

describe("colourRoute time mode", () => {
  it("runs from the start colour to the finish colour", () => {
    const fc = colourRoute(stream(6), "time", null);
    const colours = fc.features.map((f) => f.properties.colour);
    expect(colours[0]).toBe(progressColour(10 / 50));
    expect(colours[colours.length - 1]).toBe("#2B2A6B");
  });

  it("uses fraction 0 when no time passes", () => {
    const fc = colourRoute(stream(3, { t: [5, 5, 5] }), "time", null);
    expect(fc.features.every((f) => f.properties.colour === "#E0A21B")).toBe(true);
  });
});

describe("kmMarkers", () => {
  it("returns one marker per whole kilometre", () => {
    const s = stream(6, { dist: [0, 500, 1000, 1500, 2000, 2500] });
    expect(kmMarkers(s).map((m) => m.km)).toEqual([1, 2]);
  });
});
