import { describe, expect, it } from "vitest";
import { buildContext } from "../context";
import { makeInput, seg } from "../test-helpers";
import type { AnalysisInput, AnalysisSegment } from "../types";
import { runWalkRules } from "./run-walk";

const rules = (input: AnalysisInput) => runWalkRules(input, buildContext(input));

function intervals(runs: number, walks: number, avgHr: number | null = null): AnalysisSegment[] {
  const out: AnalysisSegment[] = [];
  let at = 0;
  for (let i = 0; i < Math.max(runs, walks); i++) {
    if (i < runs) {
      out.push({ ...seg("run", at, 60, 200), avgHr });
      at += 60;
    }
    if (i < walks) {
      out.push(seg("walk", at, 60, 100));
      at += 60;
    }
  }
  return out;
}

describe("W1 run/walk summary", () => {
  it("always gives an info finding with the counts", () => {
    const o = rules(makeInput({ isRunWalk: true, segments: intervals(10, 12) }))[0];
    expect(o.assessed).toBe(true);
    expect(o.findings).toHaveLength(1);
    const f = o.findings[0];
    expect(f.code).toBe("W1");
    expect(f.kind).toBe("info");
    expect(f.priority).toBe(80);
    expect(f.evidence).toEqual({
      runSegments: 10,
      walkSegments: 12,
      avgRunPace: 300,
      avgWalkPace: 600,
      runningSharePercent: 45.5,
    });
  });

  it("omits the walk pace when no walk segment has distance", () => {
    const segments = [seg("run", 0, 60, 200), seg("walk", 60, 60, 0)];
    const f = rules(makeInput({ isRunWalk: true, segments }))[0].findings[0];
    expect(f.evidence).not.toHaveProperty("avgWalkPace");
  });

  it("is not assessed for continuous runs", () => {
    const o = rules(makeInput({ segments: intervals(10, 12) }))[0];
    expect(o).toEqual({ assessed: false, findings: [], notAssessed: [] });
  });
});

describe("W2 running heart rate", () => {
  const run = (avgHr: number, extra: Partial<AnalysisInput> = {}) =>
    rules(
      makeInput({ isRunWalk: true, maxHr: 200, segments: intervals(6, 6, avgHr), ...extra }),
    )[1];

  it("watches 172 against a maximum of 200", () => {
    const o = run(172);
    expect(o.assessed).toBe(true);
    expect(o.findings[0].code).toBe("W2");
    expect(o.findings[0].kind).toBe("watch");
    expect(o.findings[0].evidence).toEqual({ runningHr: 172, maxHr: 200, percentOfMax: 86 });
    expect(o.findings[0].priority).toBe(12);
  });

  it("is a problem from 92 percent", () => {
    const o = run(185);
    expect(o.findings[0].kind).toBe("problem");
    expect(o.findings[0].evidence).toMatchObject({ percentOfMax: 92.5 });
  });

  it("has no finding below 85 percent", () => {
    const o = run(150);
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("skips tempo runs", () => {
    expect(run(190, { runType: "tempo" })).toEqual({
      assessed: false,
      findings: [],
      notAssessed: [],
    });
  });

  it("treats a null run type as not tempo", () => {
    expect(run(190, { runType: null }).findings).toHaveLength(1);
  });

  it("is not assessed without a maximum heart rate", () => {
    const o = run(172, { maxHr: null });
    expect(o.assessed).toBe(false);
    expect(o.notAssessed).toEqual([{ area: "heart rate", reason: "no maximum heart rate set" }]);
  });

  it("is not assessed, with no entry, when running has no heart rate", () => {
    const o = rules(makeInput({ isRunWalk: true, maxHr: 200, segments: intervals(6, 6) }))[1];
    expect(o).toEqual({ assessed: false, findings: [], notAssessed: [] });
  });

  it("is not assessed for continuous runs", () => {
    const o = rules(makeInput({ maxHr: 200, segments: intervals(6, 6, 190) }))[1];
    expect(o.assessed).toBe(false);
    expect(o.findings).toEqual([]);
  });
});
