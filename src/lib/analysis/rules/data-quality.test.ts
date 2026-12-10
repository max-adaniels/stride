import { describe, expect, it } from "vitest";
import { makeInput, seg } from "../test-helpers";
import type { AnalysisInput } from "../types";
import { dataQualityRules } from "./data-quality";

type Cols = { hr?: (number | null)[]; cad?: (number | null)[]; lat?: (number | null)[] };

function withStream(n: number, cols: Cols, overrides: Partial<AnalysisInput> = {}) {
  const nulls = Array.from({ length: n }, () => null);
  return makeInput({
    stream: {
      t: Array.from({ length: n }, (_, i) => i),
      lat: cols.lat ?? nulls,
      lng: nulls,
      dist: nulls,
      alt: nulls,
      hr: cols.hr ?? nulls,
      cad: cols.cad ?? nulls,
      spd: nulls,
    },
    ...overrides,
  });
}

const rules = (input: AnalysisInput) => dataQualityRules(input);
const fill = (n: number, v: number) => Array.from({ length: n }, () => v);

describe("D1 doubtful heart rate", () => {
  it("flags heart rate locked to cadence for over 5 minutes", () => {
    const o = rules(withStream(400, { hr: fill(400, 170), cad: fill(400, 172) }))[0];
    expect(o.assessed).toBe(false);
    expect(o.findings).toHaveLength(1);
    expect(o.findings[0].code).toBe("D1");
    expect(o.findings[0].kind).toBe("info");
    expect(o.findings[0].evidence).toEqual({ lockSeconds: 399 });
    expect(o.findings[0].priority).toBe(70);
    expect(o.findings[0].explanation).toContain("within 5 bpm for 399 seconds");
  });

  describe("on run/walk runs", () => {
    // 0-399 s running, 400-799 s walking. HR 170 throughout.
    const segments = [seg("run", 0, 400, 1200), seg("walk", 400, 400, 400)];
    const hr = fill(800, 170);
    const runWalk = (cad: number[]) =>
      rules(withStream(800, { hr, cad }, { isRunWalk: true, segments }))[0];
    const split = (runCad: number, walkCad: number) => [
      ...fill(400, runCad),
      ...fill(400, walkCad),
    ];

    it("ignores lock while running", () => {
      expect(runWalk(split(172, 100)).findings).toEqual([]);
    });

    it("flags lock during walks", () => {
      const f = runWalk(split(100, 172)).findings;
      expect(f).toHaveLength(1);
      expect(f[0].evidence).toEqual({ lockSeconds: 399 });
    });

    it("keeps the jump check unchanged", () => {
      const jumpy = fill(800, 140);
      for (const i of [3, 6, 9, 12]) jumpy[i] = 180;
      const o = rules(
        withStream(800, { hr: jumpy, cad: fill(800, 90) }, { isRunWalk: true, segments }),
      )[0];
      expect(o.findings[0].evidence).toEqual({ hrJumps: 8 });
    });
  });

  it("flags repeated jumps of over 30 bpm in a second", () => {
    const hr = fill(20, 140);
    for (const i of [3, 6, 9, 12]) hr[i] = 180;
    const o = rules(withStream(20, { hr, cad: fill(20, 90) }))[0];
    expect(o.findings).toHaveLength(1);
    expect(o.findings[0].evidence).toEqual({ hrJumps: 8 });
  });

  it("says nothing for clean data", () => {
    const o = rules(withStream(400, { hr: fill(400, 150), cad: fill(400, 170) }))[0];
    expect(o.assessed).toBe(false);
    expect(o.findings).toEqual([]);
  });
});

describe("D2 GPS gaps", () => {
  const lat = (n: number, nullEvery: number) =>
    Array.from({ length: n }, (_, i) => (i % nullEvery < 1 ? null : 1));

  it("flags a GPS gap share over 5 percent", () => {
    const n = 101;
    const o = rules(withStream(n, { lat: lat(n, 12 + 0) }))[1];
    expect(o.assessed).toBe(false);
    expect(o.findings).toHaveLength(1);
    expect(o.findings[0].code).toBe("D2");
    expect(o.findings[0].kind).toBe("info");
    expect(o.findings[0].evidence).toEqual({ gapPercent: 9 });
    expect(o.findings[0].priority).toBe(75);
  });

  it("says nothing without GPS and adds no not-assessed entry", () => {
    const n = 101;
    const o = rules(withStream(n, { lat: lat(n, 12) }, { hasGps: false }))[1];
    expect(o.assessed).toBe(false);
    expect(o.findings).toEqual([]);
    expect(o.notAssessed).toEqual([]);
  });
});
