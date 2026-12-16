import { describe, expect, it } from "vitest";
import { circles } from "./zone-map";

const zone = { id: "z1", label: "Zone", lat: 0, lng: 0, radiusM: 1000 };

const east = (c: ReturnType<typeof circles>) => c.features[0].geometry.coordinates[0][0][0];

describe("privacy-zone circles", () => {
  it("draw each zone at its full radius by default", () => {
    expect(east(circles([zone], null))).toBeCloseTo(1000 / 111_195, 6);
  });

  it("grow from the centre: a scale of a half draws half the radius, around the same centre", () => {
    expect(east(circles([zone], null, 0.5))).toBeCloseTo(500 / 111_195, 6);
    expect(east(circles([zone], null, 0))).toBe(0);
  });
});
