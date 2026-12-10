import { describe, expect, it } from "vitest";
import { computeSplits } from "./splits";
import { constantStream, streamFrom } from "./test-helpers";

describe("computeSplits", () => {
  it("gives six 1000 m splits at 250 s/km for 6000 m at 4 m/s", () => {
    const splits = computeSplits(constantStream(4, 1500));
    expect(splits).toHaveLength(6);
    for (const s of splits) {
      expect(s.distanceM).toBeCloseTo(1000, 1);
      expect(s.durationS).toBeCloseTo(250, 1);
      expect(s.paceSPerKm).toBeCloseTo(250, 1);
    }
    expect(splits.map((s) => s.index)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("makes the last split partial: 2500 m gives 500 m in 125 s", () => {
    const splits = computeSplits(constantStream(4, 625));
    expect(splits).toHaveLength(3);
    expect(splits[2].distanceM).toBeCloseTo(500, 1);
    expect(splits[2].durationS).toBeCloseTo(125, 1);
    expect(splits[2].paceSPerKm).toBeCloseTo(250, 1);
  });

  it("does not depend on the sampling interval (1 to 14 s)", () => {
    const splits = computeSplits(constantStream(4, 1500, [1, 14, 5, 3, 9]));
    expect(splits).toHaveLength(6);
    for (const s of splits) expect(s.paceSPerKm).toBeCloseTo(250, 0);
  });

  it("copes with a 60 s gap between samples", () => {
    const s = streamFrom([
      ...Array.from({ length: 61 }, (_, i) => ({ t: i * 5, dist: i * 5 * 4 })),
      { t: 360, dist: 1440 },
      { t: 365, dist: 1460 },
    ]);
    const splits = computeSplits(s);
    expect(splits).toHaveLength(2);
    for (const sp of splits) {
      expect(Number.isFinite(sp.paceSPerKm)).toBe(true);
      expect(sp.durationS).toBeGreaterThan(0);
    }
  });

  it("gives one partial split for a run under 1 km", () => {
    const splits = computeSplits(constantStream(4, 150));
    expect(splits).toHaveLength(1);
    expect(splits[0].distanceM).toBeCloseTo(600, 1);
  });

  it("returns no splits for zero distance or a single sample", () => {
    expect(
      computeSplits(
        streamFrom([
          { t: 0, dist: 0 },
          { t: 60, dist: 0 },
        ]),
      ),
    ).toEqual([]);
    expect(computeSplits(streamFrom([{ t: 0, dist: 0 }]))).toEqual([]);
  });

  it("averages heart rate and cadence and sums elevation change per split", () => {
    const s = constantStream(4, 500, 5, { hr: 150, cad: 160 });
    s.alt = s.t.map((_, i) => 10 + i); // climbs 1 m per sample (5 s)
    const [first, second] = computeSplits(s);
    expect(first.avgHr).toBe(150);
    expect(first.avgCadenceSpm).toBe(160);
    expect(first.elevationChangeM).toBeCloseTo(50, 0);
    expect(second.avgHr).toBe(150);
  });

  it("leaves heart rate null when the stream has none", () => {
    expect(computeSplits(constantStream(4, 300))[0].avgHr).toBeNull();
  });
});

describe("partial final split", () => {
  it("drops a tiny remainder so drift cannot give an absurd pace", () => {
    const s = constantStream(4, 1250, 250); // 5000 m
    const t = s.t[s.t.length - 1];
    s.t.push(t + 200);
    for (const k of ["lat", "lng", "alt", "hr", "cad", "spd"] as const)
      s[k].push(s[k][s[k].length - 1]);
    s.dist.push((s.dist[s.dist.length - 1] ?? 0) + 1.5);
    const splits = computeSplits(s);
    expect(splits).toHaveLength(5);
  });
});
