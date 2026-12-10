import { describe, expect, it } from "vitest";
import { normalisedActivitySchema, parsedActivitySchema } from "./types";
import { minimalParsedActivity } from "./test-helpers";

const sha = "a".repeat(64);

describe("activity schemas", () => {
  it("accepts a minimal activity with a hash", () => {
    expect(
      normalisedActivitySchema.safeParse({ ...minimalParsedActivity(), fileSha256: sha }).success,
    ).toBe(true);
  });
  it("rejects a bad hash, zero moving time and mismatched stream arrays", () => {
    expect(
      normalisedActivitySchema.safeParse({ ...minimalParsedActivity(), fileSha256: "nope" })
        .success,
    ).toBe(false);
    expect(parsedActivitySchema.safeParse(minimalParsedActivity({ movingS: 0 })).success).toBe(
      false,
    );
    const bad = minimalParsedActivity();
    bad.stream!.hr = [1];
    expect(parsedActivitySchema.safeParse(bad).success).toBe(false);
  });
  it("rejects streams above 21,600 samples", () => {
    const n = 21601;
    const col = Array<number | null>(n).fill(null);
    const stream = {
      t: Array.from({ length: n }, (_, i) => i),
      lat: col,
      lng: col,
      dist: col,
      alt: col,
      hr: col,
      cad: col,
      spd: col,
    };
    expect(parsedActivitySchema.safeParse(minimalParsedActivity({ stream })).success).toBe(false);
  });
});
