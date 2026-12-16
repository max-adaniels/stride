import { describe, expect, it } from "vitest";
import { partialCollection } from "./route-draw";

const line = (coordinates: [number, number][], km: number) => ({
  type: "Feature" as const,
  properties: { km },
  geometry: { type: "LineString" as const, coordinates },
});

const collection = {
  type: "FeatureCollection" as const,
  features: [
    line(
      [
        [0, 0],
        [1, 0],
      ],
      1,
    ),
    line(
      [
        [1, 0],
        [2, 0],
        [3, 0],
      ],
      2,
    ),
  ],
};

describe("partialCollection", () => {
  it("draws nothing at the start", () => {
    expect(partialCollection(collection, 0).features).toEqual([]);
  });

  it("draws the whole route at the end, unchanged", () => {
    expect(partialCollection(collection, 1)).toEqual(collection);
  });

  it("draws from the start up to the fraction of the route's length, keeping each piece's colours", () => {
    const half = partialCollection(collection, 0.5);
    expect(half.features).toHaveLength(2);
    expect(half.features[0]).toEqual(collection.features[0]);
    expect(half.features[1].properties).toEqual({ km: 2 });
    expect(half.features[1].geometry.coordinates).toEqual([
      [1, 0],
      [1.5, 0],
    ]);
  });

  it("copes with an empty route", () => {
    const empty = { type: "FeatureCollection" as const, features: [] };
    expect(partialCollection(empty, 0.5)).toEqual(empty);
  });
});
