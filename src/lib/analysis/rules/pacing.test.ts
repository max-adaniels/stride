import { describe, expect, it } from "vitest";
import type { AnalysisContext } from "../context";
import { buildContext } from "../context";
import { makeInput, seg, stoppedRunStream } from "../test-helpers";
import type { AnalysisInput, AnalysisSplit, Finding } from "../types";
import { pacingRules } from "./pacing";

function split(paceSPerKm: number, elevationChangeM: number | null = 0): AnalysisSplit {
  return { distanceM: 1000, durationS: paceSPerKm, paceSPerKm, elevationChangeM };
}

function ctxWith(overrides: Partial<AnalysisContext> = {}): AnalysisContext {
  return {
    runningStretches: [],
    isRunning: true,
    runningSampleMask: null,
    halves: null,
    drift: null,
    ...overrides,
  };
}

function halves(first: number, second: number) {
  return { firstPaceSPerKm: first, secondPaceSPerKm: second };
}

function finding(outcome: { findings: Finding[] }): Finding | undefined {
  return outcome.findings[0];
}

function stretches(paces: number[]) {
  // Each stretch is 1 km at the given pace, 60 s walk gaps between.
  let t = 0;
  return paces.map((p) => {
    const s = seg("run", t, p, 1000);
    t += p + 60;
    return s;
  });
}

function runWalkInput(paces: number[]): { input: AnalysisInput; ctx: AnalysisContext } {
  const segments = stretches(paces);
  const input = makeInput({ isRunWalk: true, distanceM: paces.length * 1000, segments });
  return { input, ctx: buildContext(input) };
}

describe("P1 even pacing on km splits", () => {
  const input = (splits: AnalysisSplit[], distanceM = 8000) => makeInput({ splits, distanceM });

  it("is a strength when middle splits are steady (first and last excluded)", () => {
    const splits = [360, 365, 362, 361, 363, 390].map((p) => split(p));
    const [p1] = pacingRules(input(splits, 6000), ctxWith());
    expect(p1.assessed).toBe(true);
    const f = finding(p1)!;
    expect(f.code).toBe("P1");
    expect(f.kind).toBe("strength");
    expect(f.evidence).toHaveProperty("cvPercent");
    expect(f.title).toBe("Steady pacing");
  });

  it("is assessed with no finding when splits vary by 10 percent", () => {
    const splits = [360, 330, 400, 340, 395, 360, 350].map((p) => split(p));
    const [p1] = pacingRules(input(splits), ctxWith());
    expect(p1.assessed).toBe(true);
    expect(p1.findings).toEqual([]);
  });

  it("excludes a split with a large ascent", () => {
    const splits = [split(360), split(362), split(430, 25), split(361), split(363), split(360)];
    const [p1] = pacingRules(input(splits, 6000), ctxWith());
    expect(finding(p1)?.kind).toBe("strength");
  });

  it("is not assessed below 3 km, with no not-assessed entry", () => {
    const splits = [360, 365, 362, 361, 363].map((p) => split(p));
    const [p1] = pacingRules(input(splits, 2500), ctxWith());
    expect(p1.assessed).toBe(false);
    expect(p1.notAssessed).toEqual([]);
  });

  it("is not assessed with too few usable splits, with no entry", () => {
    const splits = [360, 365, 362, 361].map((p) => split(p));
    const [p1] = pacingRules(input(splits, 4000), ctxWith());
    expect(p1.assessed).toBe(false);
    expect(p1.notAssessed).toEqual([]);
  });

  it("records not recorded when a continuous run has no splits and no stream", () => {
    const [p1] = pacingRules(input([]), ctxWith());
    expect(p1.assessed).toBe(false);
    expect(p1.notAssessed).toEqual([{ area: "pacing", reason: "not recorded" }]);
  });
});

describe("P1 even pacing on running stretches", () => {
  it("is a strength for four steady stretches", () => {
    const { input, ctx } = runWalkInput([360, 365, 362, 361]);
    const [p1] = pacingRules(input, ctx);
    expect(finding(p1)?.kind).toBe("strength");
    expect(finding(p1)?.explanation).toContain("running pace");
  });

  it("is not assessed with three stretches", () => {
    const { input, ctx } = runWalkInput([360, 365, 362]);
    const [p1] = pacingRules(input, ctx);
    expect(p1.assessed).toBe(false);
    expect(p1.notAssessed).toEqual([]);
  });

  it("is assessed without finding when stretches vary a lot", () => {
    const { input, ctx } = runWalkInput([300, 400, 330, 420]);
    const [p1] = pacingRules(input, ctx);
    expect(p1.assessed).toBe(true);
    expect(p1.findings).toEqual([]);
  });

  it("records not recorded when there are no running stretches", () => {
    const input = makeInput({ isRunWalk: true, segments: [seg("walk", 0, 600, 800)] });
    const [p1] = pacingRules(input, buildContext(input));
    expect(p1.assessed).toBe(false);
    expect(p1.notAssessed).toEqual([{ area: "pacing", reason: "not recorded" }]);
  });
});

describe("P2 fading", () => {
  const run = (first: number, second: number, distanceM = 5000) =>
    pacingRules(makeInput({ distanceM }), ctxWith({ halves: halves(first, second) }))[1];

  it("is a watch at +6.9 percent", () => {
    const f = finding(run(360, 385))!;
    expect(f.kind).toBe("watch");
    expect(f.code).toBe("P2");
    expect(f.evidence).toMatchObject({ firstHalfPace: 360, secondHalfPace: 385 });
    expect(f.evidence.changePercent).toBeCloseTo(6.9, 1);
    expect(f.explanation).toBe(
      "Your pace slowed from 6:00 to 6:25 /km, 6.9 percent slower in the second half.",
    );
  });

  it("is a problem at +11 percent with a suggestion", () => {
    const f = finding(run(360, 400))!;
    expect(f.kind).toBe("problem");
    expect(f.suggestion).toBe("Try starting 10 to 15 seconds per km slower.");
  });

  it("is assessed with no finding at +3 percent", () => {
    const o = run(360, 371);
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is not assessed under 3 km", () => {
    const o = run(360, 400, 2900);
    expect(o.assessed).toBe(false);
    expect(o.notAssessed).toEqual([]);
  });

  it("is not assessed without halves", () => {
    const o = pacingRules(makeInput(), ctxWith())[1];
    expect(o.assessed).toBe(false);
  });

  it("uses the same evidence keys for run/walk and says running pace", () => {
    const { input, ctx } = runWalkInput([360, 360, 400, 400]);
    const f = finding(pacingRules(input, ctx)[1])!;
    expect(Object.keys(f.evidence).sort()).toEqual([
      "changePercent",
      "firstHalfPace",
      "secondHalfPace",
    ]);
    expect(f.explanation).toContain("running pace");
  });
});

describe("P3 negative split", () => {
  const run = (second: number, drift: number | null) =>
    pacingRules(makeInput(), ctxWith({ halves: halves(360, second), drift }))[2];

  it("is a strength when 2.5 percent faster with low drift", () => {
    const f = finding(run(351, 0.03))!;
    expect(f.kind).toBe("strength");
    expect(f.title).toBe("Negative split");
    expect(f.explanation).toBe(
      "Your second half was 2.5 percent faster than your first, 5:51 /km against 6:00 /km.",
    );
  });

  it("has no finding when drift is 0.06", () => {
    const o = run(351, 0.06);
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is a strength with no heart-rate drift at all", () => {
    expect(finding(run(351, null))?.kind).toBe("strength");
  });

  it("has no finding when only 1 percent faster", () => {
    expect(run(356, 0.01).findings).toEqual([]);
  });

  it("is not assessed without halves", () => {
    expect(pacingRules(makeInput(), ctxWith())[2].assessed).toBe(false);
  });
});

describe("P4 fast start", () => {
  // 5 km in 1800 s: average 360 s/km. First 500 m in 164 s is 328 s/km, 8.9 percent faster.
  const stream = {
    t: [0, 164, 1800],
    lat: [null, null, null],
    lng: [null, null, null],
    dist: [0, 500, 5000],
    alt: [null, null, null],
    hr: [null, null, null],
    cad: [null, null, null],
    spd: [null, null, null],
  };

  it("is a watch when the start was fast and P2 fired", () => {
    const input = makeInput({ stream });
    const o = pacingRules(input, ctxWith({ halves: halves(340, 375) }))[3];
    expect(o.assessed).toBe(true);
    const f = finding(o)!;
    expect(f.code).toBe("P4");
    expect(f.kind).toBe("watch");
    expect(f.title).toBe("Started too fast");
    expect(f.explanation).toBe(
      "Your opening pace of 5:28 /km was 8.9 percent faster than your average of 6:00 /km, and you slowed later.",
    );
  });

  it("has no finding without P2", () => {
    const input = makeInput({ stream });
    const o = pacingRules(input, ctxWith({ halves: halves(360, 362) }))[3];
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is not assessed when the opening pace cannot be computed", () => {
    const input = makeInput({ stream: null });
    const o = pacingRules(input, ctxWith({ halves: halves(340, 375) }))[3];
    expect(o.assessed).toBe(false);
  });

  it("uses the first running stretch on run/walk runs", () => {
    const { input, ctx } = runWalkInput([300, 380, 380, 380]);
    const o = pacingRules(input, ctx)[3];
    expect(o.assessed).toBe(true);
    expect(finding(o)?.kind).toBe("watch");
  });
});

describe("short run/walk run", () => {
  it("is not assessed on all four rules and does not throw", () => {
    const input = makeInput({
      isRunWalk: true,
      distanceM: 80,
      segments: [seg("run", 0, 25, 80)],
    });
    const outcomes = pacingRules(input, buildContext(input));
    expect(outcomes).toHaveLength(4);
    expect(outcomes.map((o) => o.assessed)).toEqual([false, false, false, false]);
  });
});

describe("evidence is always finite", () => {
  it("has finite numbers or non-empty strings", () => {
    const { input, ctx } = runWalkInput([360, 365, 362, 361]);
    for (const o of pacingRules(input, ctx)) {
      for (const f of o.findings) {
        expect(Object.keys(f.evidence).length).toBeGreaterThan(0);
        for (const v of Object.values(f.evidence)) {
          if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
          else expect(v.length).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe("continuous run with a stop counts moving time only", () => {
  const run = (stopAtM: number) => {
    const input = makeInput({ distanceM: 5000, movingS: 1800, stream: stoppedRunStream(stopAtM) });
    return pacingRules(input, buildContext(input));
  };

  it("a stop in the second half gives no P2 finding", () => {
    const o = run(4000);
    expect(o[1].assessed).toBe(true);
    expect(o[1].findings).toEqual([]);
  });

  it("a stop in the first half gives no P3 finding", () => {
    const o = run(1000);
    expect(o[2].assessed).toBe(true);
    expect(o[2].findings).toEqual([]);
  });

  it("a stop in the opening stretch does not make P4 fire or change the opening pace", () => {
    const o = run(200);
    expect(o[3].findings).toEqual([]);
  });
});
