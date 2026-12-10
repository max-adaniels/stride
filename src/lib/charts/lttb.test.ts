import { describe, expect, it } from "vitest";
import { lttb } from "./lttb";

const pts = (n: number, f: (i: number) => number | null) =>
  Array.from({ length: n }, (_, i) => ({ x: i, y: f(i) }));

describe("lttb", () => {
  it("reduces to the target, keeping first and last and a sharp spike", () => {
    const input = pts(10000, (i) => (i === 4321 ? 1000 : Math.sin(i / 50)));
    const out = lttb(input, 600);
    expect(out).toHaveLength(600);
    expect(out[0].x).toBe(0);
    expect(out[out.length - 1].x).toBe(9999);
    expect(out.some((p) => p.y === 1000)).toBe(true);
  });

  it("returns short input unchanged", () => {
    const input = pts(10, (i) => i);
    expect(lttb(input, 600)).toBe(input);
  });

  it("never selects null-y points", () => {
    const input = pts(5000, (i) => (i % 7 === 0 ? null : Math.cos(i / 20)));
    const out = lttb(input, 300);
    expect(out.every((p) => p.y !== null)).toBe(true);
    expect(out.length).toBeLessThanOrEqual(300);
  });
});
