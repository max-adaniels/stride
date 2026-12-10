import { describe, expect, it } from "vitest";
import { buildContext } from "../context";
import { makeInput, seg } from "../test-helpers";
import type { AnalysisInput } from "../types";
import { cadenceRules } from "./cadence";

function streamWith(t: number[], cad: (number | null)[]) {
  const nulls = t.map(() => null);
  return { t, lat: nulls, lng: nulls, dist: nulls, alt: nulls, hr: nulls, cad, spd: nulls };
}

function continuous(paceSPerKm: number, cadence: number | null): AnalysisInput {
  const t = [0, 1, 2, 3];
  return makeInput({
    distanceM: 5000,
    movingS: (paceSPerKm * 5000) / 1000,
    stream: streamWith(t, [cadence, cadence, cadence, cadence]),
  });
}

function c1(input: AnalysisInput) {
  return cadenceRules(input, buildContext(input))[0];
}

describe("C1 cadence", () => {
  it("watches low cadence at a fast pace", () => {
    const o = c1(continuous(360, 155));
    expect(o.assessed).toBe(true);
    expect(o.findings[0].code).toBe("C1");
    expect(o.findings[0].kind).toBe("watch");
    expect(o.findings[0].evidence).toEqual({ cadenceSpm: 155, paceSPerKm: 360 });
    expect(o.findings[0].priority).toBe(55);
  });

  it("is ok from 170", () => {
    const f = c1(continuous(360, 172)).findings[0];
    expect(f.kind).toBe("ok");
    expect(f.title).toBe("Good cadence");
  });

  it("assesses 165 with no finding", () => {
    const o = c1(continuous(360, 165));
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("shows an info finding at a slow pace", () => {
    const o = c1(continuous(480, 150));
    expect(o.assessed).toBe(true);
    expect(o.findings[0].kind).toBe("info");
    expect(o.findings[0].evidence).toEqual({ cadenceSpm: 150, paceSPerKm: 480 });
    expect(o.findings[0].explanation).toBe(
      "Your cadence averaged 150 steps per minute at a pace of 8:00 /km.",
    );
  });

  it("is not assessed when cadence is missing", () => {
    const o = c1(continuous(360, null));
    expect(o.assessed).toBe(false);
    expect(o.notAssessed).toEqual([{ area: "cadence", reason: "not recorded" }]);
  });

  it("uses running stretches for run/walk", () => {
    const run = { ...seg("run", 0, 300, 833.3333), avgCadenceSpm: 155 };
    const walk = { ...seg("walk", 300, 300, 300), avgCadenceSpm: 100 };
    const input = makeInput({ isRunWalk: true, segments: [run, walk] });
    const o = c1(input);
    expect(o.findings[0].kind).toBe("watch");
    expect(o.findings[0].evidence).toEqual({ cadenceSpm: 155, paceSPerKm: 360 });
  });
});

describe("C2 cadence fade", () => {
  function fade(finalCad: number): AnalysisInput {
    const t = Array.from({ length: 90 }, (_, i) => i);
    const cad = t.map((s) => (s < 60 ? 170 : finalCad));
    return makeInput({ stream: streamWith(t, cad) });
  }
  const c2 = (input: AnalysisInput) => cadenceRules(input, buildContext(input))[1];

  it("watches a 6 percent drop in the final third", () => {
    const o = c2(fade(159.8));
    expect(o.assessed).toBe(true);
    expect(o.findings[0].code).toBe("C2");
    expect(o.findings[0].kind).toBe("watch");
    expect(o.findings[0].evidence).toEqual({ dropPercent: 6, firstSpm: 170, finalSpm: 160 });
    expect(o.findings[0].priority).toBe(50);
  });

  it("ignores a 3 percent drop", () => {
    const o = c2(fade(164.9));
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is not assessed without a cadence stream", () => {
    const o = c2(makeInput());
    expect(o.assessed).toBe(false);
    expect(o.notAssessed).toEqual([]);
  });
});
