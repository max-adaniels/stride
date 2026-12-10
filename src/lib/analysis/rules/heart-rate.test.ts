import { describe, expect, it } from "vitest";
import type { AnalysisContext } from "../context";
import { makeInput } from "../test-helpers";
import type { AnalysisInput, Finding } from "../types";
import { heartRateRules } from "./heart-rate";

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

function streamWith(hr: (number | null)[]) {
  const nulls = hr.map(() => null);
  return {
    t: hr.map((_, i) => i),
    lat: nulls,
    lng: nulls,
    dist: nulls,
    alt: nulls,
    hr,
    cad: nulls,
    spd: nulls,
  };
}

const withHr = streamWith([140, 150, 160]);
const noHr = streamWith([null, null, null]);

function first(o: { findings: Finding[] }): Finding | undefined {
  return o.findings[0];
}

const ZONES = [600, 600, 900, 300, 0];

describe("H1 heart-rate drift", () => {
  const run = (drift: number | null) =>
    heartRateRules(makeInput({ stream: withHr }), ctxWith({ drift }), ZONES)[0];

  it("is a strength under 3 percent", () => {
    const f = first(run(0.02))!;
    expect(f.code).toBe("H1");
    expect(f.kind).toBe("strength");
    expect(f.evidence).toEqual({ driftPercent: 2 });
    expect(f.explanation).toBe("Your heart rate stayed steady for the pace you held (drift 2%).");
    expect(f.priority).toBe(25);
  });

  it("is assessed with no finding between 3 and 5 percent", () => {
    const o = run(0.04);
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is a watch at exactly 5 percent and exactly 8 percent", () => {
    expect(first(run(0.05))!.kind).toBe("watch");
    expect(first(run(0.06))!.kind).toBe("watch");
    expect(first(run(0.08))!.kind).toBe("watch");
  });

  it("is a problem over 8 percent with the catalogue suggestion", () => {
    const f = first(run(0.1))!;
    expect(f.kind).toBe("problem");
    expect(f.evidence).toEqual({ driftPercent: 10 });
    expect(f.suggestion).toContain("more easy aerobic running, hydration");
  });

  it("is not assessed, with no entry, when the run was too short for drift", () => {
    const o = run(null);
    expect(o.assessed).toBe(false);
    expect(o.findings).toEqual([]);
    expect(o.notAssessed).toEqual([]);
  });
});

describe("no heart rate", () => {
  it.each([null, noHr])("records not recorded once and assesses nothing", (stream) => {
    const input = makeInput({ stream, runType: "easy" });
    const out = heartRateRules(input, ctxWith({ drift: 0.1 }), ZONES);
    expect(out).toHaveLength(4);
    expect(out.every((o) => !o.assessed && o.findings.length === 0)).toBe(true);
    expect(out.flatMap((o) => o.notAssessed)).toEqual([
      { area: "heart rate", reason: "not recorded" },
    ]);
  });

  it("adds only the heart rate entry even when run type is missing", () => {
    const out = heartRateRules(makeInput({ stream: null }), ctxWith(), null);
    expect(out.flatMap((o) => o.notAssessed)).toEqual([
      { area: "heart rate", reason: "not recorded" },
    ]);
  });
});

describe("H2 easy run too hard", () => {
  const run = (zones: number[] | null, runType: AnalysisInput["runType"] = "easy") =>
    heartRateRules(makeInput({ stream: withHr, runType }), ctxWith(), zones)[1];

  it("is a watch at 50 percent in zone 3 or above", () => {
    const f = first(run(ZONES))!;
    expect(f.code).toBe("H2");
    expect(f.kind).toBe("watch");
    expect(f.title).toBe("Easy run went too hard");
    expect(f.suggestion).toBe("Slow down so easy runs feel conversational.");
    expect(f.evidence).toEqual({ zone3PlusPercent: 50, runType: "easy" });
    expect(f.priority).toBe(15);
  });

  it.each([
    ["easy", "Easy run went too hard"],
    ["long", "Long run went too hard"],
    ["recovery", "Recovery run went too hard"],
  ] as const)("names the %s run type in the title", (runType, title) => {
    expect(first(run(ZONES, runType))!.title).toBe(title);
  });

  it("is a problem over 50 percent", () => {
    expect(first(run([300, 300, 900, 900, 0]))!.kind).toBe("problem");
    expect(first(run([300, 300, 900, 900, 0], "long"))!.kind).toBe("problem");
    expect(first(run([300, 300, 900, 900, 0], "recovery"))!.kind).toBe("problem");
  });

  it("does not fire at exactly 30 percent", () => {
    const o = run([700, 0, 300, 0, 0]);
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("is a watch just over 30 percent", () => {
    expect(first(run([690, 0, 310, 0, 0]))!.kind).toBe("watch");
  });

  it("is not assessed for a tempo run", () => {
    const o = run(ZONES, "tempo");
    expect(o.assessed).toBe(false);
    expect(o.notAssessed).toEqual([]);
  });
});

describe("H3 hard run effort", () => {
  const run = (zones: number[], runType: AnalysisInput["runType"] = "tempo") =>
    heartRateRules(makeInput({ stream: withHr, runType }), ctxWith(), zones)[2];

  it("is a watch with 10 percent in zones 4 and 5", () => {
    const f = first(run([300, 300, 300, 50, 50]))!;
    expect(f.code).toBe("H3");
    expect(f.kind).toBe("watch");
    expect(f.evidence).toEqual({ zone4PlusPercent: 10, runType: "tempo" });
    expect(f.priority).toBe(35);
  });

  it("has no finding with 40 percent", () => {
    const o = run([300, 100, 200, 200, 200], "intervals");
    expect(o.assessed).toBe(true);
    expect(o.findings).toEqual([]);
  });

  it("does not fire at exactly 20 percent", () => {
    expect(run([400, 200, 200, 100, 100], "race").findings).toEqual([]);
  });

  it("is not assessed for an easy run", () => {
    expect(run([300, 300, 300, 50, 50], "easy").assessed).toBe(false);
  });
});

describe("H4 well-judged easy run", () => {
  const run = (zones: number[], runType: AnalysisInput["runType"] = "easy") =>
    heartRateRules(makeInput({ stream: withHr, runType }), ctxWith(), zones)[3];

  it("is a strength with 85 percent in zones 1 and 2", () => {
    const f = first(run([500, 350, 100, 50, 0]))!;
    expect(f.code).toBe("H4");
    expect(f.kind).toBe("strength");
    expect(f.title).toBe("Well-judged easy run");
    expect(f.evidence).toEqual({ zone1And2Percent: 85, runType: "easy" });
    expect(f.priority).toBe(45);
  });

  it("is a strength at exactly 80 percent", () => {
    expect(first(run([400, 400, 100, 100, 0]))!.kind).toBe("strength");
  });

  it("has no finding at 70 percent", () => {
    expect(run([400, 300, 200, 100, 0]).findings).toEqual([]);
  });

  it("is not assessed for a long run", () => {
    expect(run([500, 350, 100, 50, 0], "long").assessed).toBe(false);
  });
});

describe("run type and zone gating", () => {
  it("adds one effort entry when there is no run type", () => {
    const out = heartRateRules(makeInput({ stream: withHr }), ctxWith({ drift: 0.02 }), ZONES);
    expect(out[0].assessed).toBe(true);
    expect(out.slice(1).every((o) => !o.assessed)).toBe(true);
    expect(out.flatMap((o) => o.notAssessed)).toEqual([
      { area: "effort", reason: "no run type set" },
    ]);
  });

  it("gives run type other no rules and no entry", () => {
    const out = heartRateRules(makeInput({ stream: withHr, runType: "other" }), ctxWith(), ZONES);
    expect(out.slice(1).every((o) => !o.assessed)).toBe(true);
    expect(out.flatMap((o) => o.notAssessed)).toEqual([]);
  });

  it("records no maximum heart rate once when zones are unavailable", () => {
    const out = heartRateRules(
      makeInput({ stream: withHr, runType: "easy" }),
      ctxWith({ drift: 0.02 }),
      null,
    );
    expect(out[0].assessed).toBe(true);
    expect(out.slice(1).every((o) => !o.assessed)).toBe(true);
    expect(out.flatMap((o) => o.notAssessed)).toEqual([
      { area: "heart rate", reason: "no maximum heart rate set" },
    ]);
  });

  it("is not assessed with no entry when the zone total is zero", () => {
    const out = heartRateRules(
      makeInput({ stream: withHr, runType: "easy" }),
      ctxWith(),
      [0, 0, 0, 0, 0],
    );
    expect(out.slice(1).every((o) => !o.assessed && o.notAssessed.length === 0)).toBe(true);
  });
});
