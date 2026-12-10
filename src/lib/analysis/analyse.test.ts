import { describe, expect, it } from "vitest";
import { buildFitFile } from "../../../tests/fixtures/build-fit";
import { deriveActivity } from "../activity/derive";
import { computeZoneSeconds } from "../activity/zone-seconds";
import type { Stream } from "../activity/types";
import { computeZones } from "../hr-zones";
import { parseFit } from "../import/fit";
import { analyseActivity } from "./analyse";
import { ENGINE_VERSION } from "./config";
import { inputFromParsed } from "./from-parsed";
import { makeInput, seg } from "./test-helpers";
import type { AnalysisInput, Finding } from "./types";
import { makeRun } from "../comparison/test-helpers";
import type { RunSummary } from "../comparison/types";

const PROFILE = {
  maxHr: 190,
  restingHr: null,
  zoneMethod: "watch" as const,
  birthYear: null,
  watchBounds: null,
};

function fixtureInput(runType: AnalysisInput["runType"] = "easy"): AnalysisInput {
  const parsed = parseFit(buildFitFile(), "fixture.fit");
  const derived = deriveActivity(parsed, PROFILE);
  return inputFromParsed(parsed, derived, { runType, maxHr: 190 });
}

/** A hand-built stream: one sample per second, heart rate and cadence as given. */
function streamOf(
  n: number,
  hr: (i: number) => number | null,
  cad: (i: number) => number | null,
  t: (i: number) => number = (i) => i,
): Stream {
  const idx = Array.from({ length: n }, (_, i) => i);
  return {
    t: idx.map(t),
    lat: idx.map(() => null),
    lng: idx.map(() => null),
    dist: idx.map((i) => i * 3),
    alt: idx.map(() => null),
    hr: idx.map(hr),
    cad: idx.map(cad),
    spd: idx.map(() => 3),
  };
}

function lockedHrInput(overrides: Partial<AnalysisInput> = {}): AnalysisInput {
  return makeInput({
    isRunWalk: true,
    hasGps: false,
    distanceM: 2000,
    movingS: 700,
    maxHr: 200,
    segments: [
      { ...seg("run", 0, 200, 1000), avgHr: 190, avgCadenceSpm: 170 },
      { ...seg("walk", 200, 350, 50), avgHr: 150, avgCadenceSpm: 110 },
      { ...seg("run", 550, 200, 1000), avgHr: 190, avgCadenceSpm: 170 },
    ],
    stream: streamOf(
      750,
      () => 170,
      () => 170,
    ),
    ...overrides,
  });
}

function allEvidenceValid(findings: Finding[]) {
  // Guard against passing vacuously on an empty list.
  expect(findings.length).toBeGreaterThan(0);
  for (const f of findings) {
    expect(Object.keys(f.evidence).length).toBeGreaterThan(0);
    for (const v of Object.values(f.evidence)) {
      if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      else expect(v.length).toBeGreaterThan(0);
    }
  }
}

describe("analyseActivity", () => {
  it("is deterministic", () => {
    const input = fixtureInput();
    const a = analyseActivity(input);
    const b = analyseActivity(input);
    expect(a).toEqual(b);
    expect(a.engineVersion).toBe(ENGINE_VERSION);
    expect(analyseActivity(fixtureInput())).toEqual(a);
  });

  it("orders findings by priority then code", () => {
    const { findings } = analyseActivity(lockedHrInput());
    expect(findings.length).toBeGreaterThan(1);
    for (let i = 1; i < findings.length; i++) {
      const p = findings[i - 1];
      const c = findings[i];
      expect(p.priority < c.priority || (p.priority === c.priority && p.code <= c.code)).toBe(true);
    }
  });

  it("every finding has non-empty evidence made of finite numbers or non-empty strings", () => {
    allEvidenceValid(analyseActivity(fixtureInput()).findings);
    allEvidenceValid(analyseActivity(lockedHrInput()).findings);
    const gappy = makeInput({
      isRunWalk: false,
      hasGps: true,
      distanceM: 3000,
      movingS: 900,
      maxHr: 190,
      runType: "easy",
      stream: streamOf(
        400,
        (i) => (i % 7 === 0 ? null : 150 + (i % 5)),
        (i) => (i % 11 === 0 ? null : 168),
        (i) => (i < 200 ? i : i + 90),
      ),
      zones: computeZones({ method: "watch", maxHr: 190 }),
    });
    allEvidenceValid(analyseActivity(gappy).findings);
  });

  it("non-running sport gets only D1/D2 and verdict not_enough_data", () => {
    const r = analyseActivity(lockedHrInput({ sport: "cycling" }));
    expect(r.verdict).toBe("not_enough_data");
    expect(r.findings.length).toBeGreaterThan(0);
    expect(r.findings.every((f) => f.code === "D1" || f.code === "D2")).toBe(true);
  });

  it("manual run without a stream is not_enough_data and lists what was not recorded", () => {
    const r = analyseActivity(
      makeInput({ source: "manual", hasGps: false, stream: null, segments: [], splits: [] }),
    );
    expect(r.verdict).toBe("not_enough_data");
    expect(r.findings).toEqual([]);
    expect(r.hrZoneSeconds).toBeNull();
    const areas = r.notAssessed.map((n) => n.area);
    expect(areas).toEqual(expect.arrayContaining(["pacing", "heart rate", "cadence"]));
    expect(areas.indexOf("pacing")).toBeLessThan(areas.indexOf("heart rate"));
    expect(areas.indexOf("heart rate")).toBeLessThan(areas.indexOf("cadence"));
  });

  it("D1 firing downgrades a W2 problem to watch", () => {
    const withD1 = analyseActivity(lockedHrInput());
    expect(withD1.findings.some((f) => f.code === "D1")).toBe(true);
    expect(withD1.findings.find((f) => f.code === "W2")?.kind).toBe("watch");

    const clean = analyseActivity(
      lockedHrInput({
        stream: streamOf(
          750,
          () => 150,
          () => 180,
        ),
      }),
    );
    expect(clean.findings.some((f) => f.code === "D1")).toBe(false);
    expect(clean.findings.find((f) => f.code === "W2")?.kind).toBe("problem");
  });

  it("hrZoneSeconds is recomputed from input.zones, in whole seconds", () => {
    const base = fixtureInput();
    const zonesA = computeZones({ method: "watch", maxHr: 190 })!;
    const zonesB = computeZones({ method: "watch", maxHr: 160 })!;
    const a = analyseActivity({ ...base, zones: zonesA });
    const b = analyseActivity({ ...base, zones: zonesB });
    expect(a.hrZoneSeconds).toEqual(computeZoneSeconds(base.stream!, zonesA).map(Math.round));
    expect(b.hrZoneSeconds).toEqual(computeZoneSeconds(base.stream!, zonesB).map(Math.round));
    expect(a.hrZoneSeconds).not.toEqual(b.hrZoneSeconds);
    expect(analyseActivity({ ...base, zones: null }).hrZoneSeconds).toBeNull();
    expect(analyseActivity({ ...base, stream: null }).hrZoneSeconds).toBeNull();
  });

  it("not-assessed entries are unique by area", () => {
    for (const input of [
      makeInput({ source: "manual", hasGps: false }),
      fixtureInput(null),
      lockedHrInput({ runType: null }),
    ]) {
      const areas = analyseActivity(input).notAssessed.map((n) => n.area);
      expect(new Set(areas).size).toBe(areas.length);
    }
  });

  describe("comparison with earlier runs", () => {
    const earlier = (i: number) =>
      makeRun({ id: `e${i}`, startedAt: `2026-11-${10 + i}T07:00:00Z` });
    const withComparison = (self: Partial<RunSummary>, over: Partial<AnalysisInput> = {}) =>
      makeInput({
        ...over,
        comparison: {
          self: makeRun({ id: "self", startedAt: "2026-12-01T07:00:00Z", ...self }),
          ownBests: { "5km": 1700 },
          history: {
            similar: [earlier(1), earlier(2)],
            earlierBests: { "5km": 1800 },
            hasEarlierRun: true,
          },
        },
      });

    it("new strengths count toward a strong verdict", () => {
      const result = analyseActivity(withComparison({ movingS: 1750 }));
      expect(result.findings.map((f) => f.code)).toEqual(["E1", "E2"]);
      expect(result.verdict).toBe("strong");
    });

    it("a slower-and-harder watch keeps the verdict at solid", () => {
      const result = analyseActivity(withComparison({ movingS: 1850, avgHr: 154 }));
      expect(result.findings.map((f) => f.code)).toEqual(["E1", "E3"]);
      expect(result.verdict).toBe("solid");
    });

    it("a non-running sport gets no comparison findings", () => {
      const result = analyseActivity(
        withComparison({ sport: "walking", movingS: 1750 }, { sport: "walking" }),
      );
      expect(result.findings.filter((f) => /^E|W3/.test(f.code))).toEqual([]);
    });

    it("lists comparison last among not-assessed areas", () => {
      const input = withComparison({ movingS: 1750 });
      input.comparison!.history.similar = [earlier(1)];
      const areas = analyseActivity(input).notAssessed.map((n) => n.area);
      expect(areas.at(-1)).toBe("comparison");
    });
  });

  it("does not mutate its input", () => {
    const input = lockedHrInput();
    const copy = structuredClone(input);
    analyseActivity(input);
    expect(input).toEqual(copy);
  });
});
