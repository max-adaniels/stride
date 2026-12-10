import { describe, expect, it } from "vitest";
import { capSamples } from "./streams";
import { constantStream } from "./test-helpers";

describe("capSamples", () => {
  it("thins a stream above the cap, keeping first and last and equal array lengths", () => {
    const s = constantStream(3, 30000, 1);
    const c = capSamples(s);
    expect(c.t.length).toBeLessThanOrEqual(21600);
    expect(c.t[0]).toBe(0);
    expect(c.t.at(-1)).toBe(30000);
    for (const k of ["lat", "lng", "dist", "alt", "hr", "cad", "spd"] as const) {
      expect(c[k]).toHaveLength(c.t.length);
    }
  });
  it("returns streams within the cap unchanged", () => {
    const s = constantStream(3, 100, 5);
    expect(capSamples(s)).toEqual(s);
  });
});
