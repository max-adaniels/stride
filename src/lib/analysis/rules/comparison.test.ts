import { describe, expect, it } from "vitest";
import type { History } from "@/lib/comparison/load";
import { makeRun } from "@/lib/comparison/test-helpers";
import type { RunSummary } from "@/lib/comparison/types";
import { makeInput } from "../test-helpers";
import type { AnalysisInput, Finding, RuleOutcome } from "../types";
import { comparisonRules } from "./comparison";

const self = makeRun({ id: "self", startedAt: "2026-12-01T07:00:00Z" });
const earlier = (i: number, over: Partial<RunSummary> = {}) =>
  makeRun({ id: `e${i}`, startedAt: `2026-11-${10 + i}T07:00:00Z`, ...over });

function inputWith(
  over: {
    self?: Partial<RunSummary>;
    ownBests?: Record<string, number>;
    history?: Partial<History>;
  } = {},
  base: Partial<AnalysisInput> = {},
): AnalysisInput {
  return makeInput({
    ...base,
    comparison: {
      self: { ...self, ...over.self },
      ownBests: over.ownBests ?? {},
      history: {
        similar: [earlier(1), earlier(2)],
        earlierBests: {},
        hasEarlierRun: true,
        ...over.history,
      },
    },
  });
}

const findings = (outcomes: RuleOutcome[]): Finding[] => outcomes.flatMap((o) => o.findings);
const byCode = (outcomes: RuleOutcome[], code: string) =>
  findings(outcomes).find((f) => f.code === code);

describe("E1 personal best", () => {
  it("reports every best in one finding, including a first effort at a distance", () => {
    const out = comparisonRules(
      inputWith({
        ownBests: { "5km": 1850, "1km": 330 },
        history: { earlierBests: { "5km": 1900 } },
      }),
    );
    const e1 = findings(out).filter((f) => f.code === "E1");
    expect(e1).toHaveLength(1);
    expect(e1[0].kind).toBe("strength");
    expect(e1[0].evidence).toMatchObject({
      best5kmSeconds: 1850,
      previous5kmSeconds: 1900,
      best1kmSeconds: 330,
    });
    expect(e1[0].evidence).not.toHaveProperty("previous1kmSeconds");
  });

  it("does not count a tie", () => {
    const out = comparisonRules(
      inputWith({ ownBests: { "5km": 1900 }, history: { earlierBests: { "5km": 1900 } } }),
    );
    expect(byCode(out, "E1")).toBeUndefined();
  });

  it("compares the longest run by distance", () => {
    const out = comparisonRules(
      inputWith({ ownBests: { longest: 8000 }, history: { earlierBests: { longest: 6000 } } }),
    );
    expect(byCode(out, "E1")?.evidence).toMatchObject({
      bestLongestM: 8000,
      previousLongestM: 6000,
    });
  });

  it("is not assessed on the first run ever", () => {
    const out = comparisonRules(
      inputWith({ ownBests: { "5km": 1850 }, history: { hasEarlierRun: false, similar: [] } }),
    );
    expect(byCode(out, "E1")).toBeUndefined();
    expect(out[0]).toMatchObject({ assessed: false, notAssessed: [] });
  });
});

describe("E2 and E3 against the last five similar runs", () => {
  // Earlier runs: 6:00 /km at 150 bpm.
  it("E2: more than 2 percent faster at equal heart rate is a strength", () => {
    const f = byCode(comparisonRules(inputWith({ self: { movingS: 1750 } })), "E2");
    expect(f?.kind).toBe("strength");
    expect(f?.evidence).toMatchObject({
      thisPace: 350,
      usualPace: 360,
      changePercent: 2.8,
      thisHr: 150,
      usualHr: 150,
      comparedRuns: 2,
    });
  });

  it("E2: not when heart rate is higher or the change is under 2 percent", () => {
    expect(
      byCode(comparisonRules(inputWith({ self: { movingS: 1750, avgHr: 151 } })), "E2"),
    ).toBeUndefined();
    expect(byCode(comparisonRules(inputWith({ self: { movingS: 1770 } })), "E2")).toBeUndefined();
  });

  it("E3: more than 2 percent slower and over 3 bpm higher is a watch, without medical words", () => {
    const f = byCode(comparisonRules(inputWith({ self: { movingS: 1850, avgHr: 154 } })), "E3");
    expect(f?.kind).toBe("watch");
    expect(f?.suggestion).toMatch(/rest/i);
    expect(`${f?.title} ${f?.explanation} ${f?.suggestion}`).not.toMatch(/ill|sick|infection/i);
  });

  it("E3: not when heart rate is only 3 bpm higher", () => {
    expect(
      byCode(comparisonRules(inputWith({ self: { movingS: 1850, avgHr: 153 } })), "E3"),
    ).toBeUndefined();
  });

  it("needs two similar earlier runs, and says so", () => {
    const out = comparisonRules(
      inputWith({
        self: { movingS: 1750 },
        ownBests: { "5km": 1700 },
        history: { similar: [earlier(1)] },
      }),
    );
    expect(byCode(out, "E2")).toBeUndefined();
    expect(out.flatMap((o) => o.notAssessed)).toEqual([
      { area: "comparison", reason: "needs 2 similar earlier runs, has 1" },
    ]);
    expect(out.filter((o) => o.assessed)).toHaveLength(1); // E1 only
  });

  it("is not assessed without heart rate in this run", () => {
    const out = comparisonRules(inputWith({ self: { movingS: 1750, avgHr: null } }));
    expect(byCode(out, "E2")).toBeUndefined();
    expect(out.flatMap((o) => o.notAssessed)).toEqual([]);
  });
});

describe("W3 running share against earlier run/walk sessions", () => {
  const rw = (share: number) => ({
    isRunWalk: true,
    running: { paceSPerKm: 330, sharePercent: share, avgHr: 170 },
  });
  const history = { similar: [earlier(1, rw(44)), earlier(2, rw(48))] };

  it("up 5 points or more is a strength", () => {
    const f = byCode(comparisonRules(inputWith({ self: rw(52), history })), "W3");
    expect(f).toMatchObject({ kind: "strength" });
    expect(f?.evidence).toMatchObject({
      runningSharePercent: 52,
      usualRunningSharePercent: 46,
      changePoints: 6,
    });
  });

  it("down 5 points or more is noted", () => {
    expect(byCode(comparisonRules(inputWith({ self: rw(41), history })), "W3")?.kind).toBe("ok");
  });

  it("a smaller change is assessed without a finding", () => {
    const out = comparisonRules(inputWith({ self: rw(49), history }));
    expect(byCode(out, "W3")).toBeUndefined();
    expect(out.filter((o) => o.assessed).length).toBeGreaterThanOrEqual(2);
  });

  it("does not apply to a continuous run", () => {
    expect(byCode(comparisonRules(inputWith({ history })), "W3")).toBeUndefined();
  });
});

describe("without comparison data", () => {
  it("adds nothing", () => {
    const out = comparisonRules(makeInput());
    expect(findings(out)).toEqual([]);
    expect(out.every((o) => !o.assessed && o.notAssessed.length === 0)).toBe(true);
  });
});

it("every finding carries numeric evidence", () => {
  const out = comparisonRules(inputWith({ self: { movingS: 1750 }, ownBests: { "5km": 1700 } }));
  expect(findings(out).length).toBeGreaterThan(0);
  for (const f of findings(out)) {
    expect(Object.values(f.evidence).length).toBeGreaterThan(0);
    for (const v of Object.values(f.evidence)) expect(typeof v).toBe("number");
  }
});
