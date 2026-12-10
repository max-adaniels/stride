import type { AnalysisContext } from "../context";
import { W1, W2 } from "../config";
import type { AnalysisInput, Evidence, RuleOutcome } from "../types";

const EPS = 1e-9;
const NOT_ASSESSED: RuleOutcome = { assessed: false, findings: [], notAssessed: [] };

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function w1(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  if (!input.isRunWalk) return NOT_ASSESSED;
  const runs = input.segments.filter((s) => s.kind === "run");
  const walks = input.segments.filter((s) => s.kind === "walk");
  const sum = (xs: { durationS: number }[]) => xs.reduce((a, s) => a + s.durationS, 0);
  const evidence: Evidence = { runSegments: runs.length, walkSegments: walks.length };

  const stretchDist = ctx.runningStretches.reduce((a, s) => a + s.distanceM, 0);
  if (stretchDist > 0) {
    evidence.avgRunPace = Math.round(sum(ctx.runningStretches) / (stretchDist / 1000));
  }
  const walking = walks.filter((s) => s.distanceM > 0);
  const walkDist = walking.reduce((a, s) => a + s.distanceM, 0);
  if (walkDist > 0) evidence.avgWalkPace = Math.round(sum(walking) / (walkDist / 1000));

  const stand = input.segments.filter((s) => s.kind === "stand");
  const total = sum(runs) + sum(walks) + sum(stand);
  if (total > 0) evidence.runningSharePercent = round1((sum(runs) / total) * 100);

  return {
    assessed: true,
    findings: [
      {
        code: "W1",
        kind: "info",
        title: "Run/walk summary",
        explanation: `You did ${runs.length} running stretches and ${walks.length} walk breaks, running for ${evidence.runningSharePercent ?? 0} percent of the session.`,
        evidence,
        suggestion: null,
        priority: W1.priority,
      },
    ],
    notAssessed: [],
  };
}

function w2(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  if (!input.isRunWalk) return NOT_ASSESSED;
  if (input.runType != null && W2.excludedTypes.includes(input.runType)) return NOT_ASSESSED;
  const withHr = ctx.runningStretches.filter((s) => s.avgHr != null && s.avgHr > 0);
  const time = withHr.reduce((a, s) => a + s.durationS, 0);
  if (time <= 0) return NOT_ASSESSED;
  if (input.maxHr == null || input.maxHr <= 0) {
    return {
      ...NOT_ASSESSED,
      notAssessed: [{ area: "heart rate", reason: "no maximum heart rate set" }],
    };
  }
  const hr = withHr.reduce((a, s) => a + (s.avgHr as number) * s.durationS, 0) / time;
  const share = hr / input.maxHr;
  if (!Number.isFinite(share)) return NOT_ASSESSED;
  if (share < W2.watchFrom - EPS) return { assessed: true, findings: [], notAssessed: [] };
  const percentOfMax = round1(share * 100);
  return {
    assessed: true,
    findings: [
      {
        code: "W2",
        kind: share >= W2.problemFrom - EPS ? "problem" : "watch",
        title: "Running heart rate is high",
        explanation: `Your heart rate while running averaged ${percentOfMax} percent of your maximum.`,
        evidence: { runningHr: Math.round(hr), maxHr: Math.round(input.maxHr), percentOfMax },
        suggestion: "Try a slower running pace, shorter run intervals or longer walk breaks.",
        priority: W2.priority,
      },
    ],
    notAssessed: [],
  };
}

/** W1 and W2 in order. Both are skipped (not assessed, no entry) unless the run is run/walk. */
export function runWalkRules(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome[] {
  return [w1(input, ctx), w2(input, ctx)];
}
