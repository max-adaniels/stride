import { formatPace } from "@/lib/format";
import type { AnalysisContext } from "../context";
import { C1, C2 } from "../config";
import type { AnalysisInput, Finding, RuleOutcome } from "../types";

const EPS = 1e-9;

function outcome(
  assessed: boolean,
  findings: Finding[] = [],
  notAssessed: RuleOutcome["notAssessed"] = [],
): RuleOutcome {
  return { assessed, findings, notAssessed };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function mean(values: number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function cadenceAndPace(
  input: AnalysisInput,
  ctx: AnalysisContext,
): { cadence: number | null; pace: number | null } {
  if (input.isRunWalk) {
    const stretches = ctx.runningStretches;
    const withCad = stretches.filter((s) => s.avgCadenceSpm != null && s.avgCadenceSpm > 0);
    const cadTime = withCad.reduce((a, s) => a + s.durationS, 0);
    const cadence =
      cadTime > 0
        ? withCad.reduce((a, s) => a + (s.avgCadenceSpm as number) * s.durationS, 0) / cadTime
        : null;
    const dist = stretches.reduce((a, s) => a + s.distanceM, 0);
    const time = stretches.reduce((a, s) => a + s.durationS, 0);
    return { cadence, pace: dist > 0 ? time / (dist / 1000) : null };
  }
  const cad = (input.stream?.cad ?? []).filter((v): v is number => v != null && v > 0);
  return {
    cadence: cad.length > 0 ? mean(cad) : null,
    pace: input.distanceM > 0 ? input.movingS / (input.distanceM / 1000) : null,
  };
}

function c1(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  const { cadence, pace } = cadenceAndPace(input, ctx);
  if (cadence == null) return outcome(false, [], [{ area: "cadence", reason: "not recorded" }]);
  if (pace == null || !Number.isFinite(pace) || !Number.isFinite(cadence)) return outcome(false);
  const cadenceSpm = Math.round(cadence);
  const paceSPerKm = Math.round(pace);
  const base = {
    code: "C1" as const,
    evidence: { cadenceSpm, paceSPerKm },
    priority: C1.priority,
  };
  const findings: Finding[] = [];
  if (pace >= C1.fastPaceSPerKm - EPS) {
    findings.push({
      ...base,
      kind: "info",
      title: "Cadence at an easy pace",
      explanation: `Your cadence averaged ${cadenceSpm} steps per minute at a pace of ${formatPace(paceSPerKm)}.`,
      suggestion: null,
    });
  } else if (cadence < C1.watchUnder - EPS) {
    findings.push({
      ...base,
      kind: "watch",
      title: "Low cadence for your pace",
      explanation: `Your cadence averaged ${cadenceSpm} steps per minute at a brisk pace, which is on the low side.`,
      suggestion: "Try quicker, shorter steps. A small cadence increase often feels smoother.",
    });
  } else if (cadence >= C1.okFrom - EPS) {
    findings.push({
      ...base,
      kind: "ok",
      title: "Good cadence",
      explanation: `Your cadence averaged ${cadenceSpm} steps per minute at a brisk pace.`,
      suggestion: null,
    });
  }
  return outcome(true, findings);
}

function c2(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  const stream = input.stream;
  const mask = ctx.runningSampleMask;
  if (!stream || !mask) return outcome(false);
  const samples: { t: number; cad: number }[] = [];
  for (let i = 0; i < stream.t.length; i++) {
    const cad = stream.cad[i];
    if (mask[i] && cad != null && cad > 0) samples.push({ t: stream.t[i], cad });
  }
  if (samples.length < 2) return outcome(false);
  samples.sort((a, b) => a.t - b.t);
  const start = samples[0].t;
  const span = samples[samples.length - 1].t - start;
  if (span <= 0) return outcome(false);
  const cut = start + (span * 2) / 3;
  const first = samples.filter((s) => s.t < cut).map((s) => s.cad);
  const last = samples.filter((s) => s.t >= cut).map((s) => s.cad);
  if (first.length === 0 || last.length === 0) return outcome(false);
  const firstMean = mean(first);
  const finalMean = mean(last);
  const drop = 1 - finalMean / firstMean;
  if (!Number.isFinite(drop)) return outcome(false);
  const findings: Finding[] = [];
  if (drop > C2.dropOver + EPS) {
    const dropPercent = round1(drop * 100);
    findings.push({
      code: "C2",
      kind: "watch",
      title: "Cadence faded late on",
      explanation: `Your cadence fell ${dropPercent} percent in the final third compared with the first two thirds.`,
      evidence: {
        dropPercent,
        firstSpm: Math.round(firstMean),
        finalSpm: Math.round(finalMean),
      },
      suggestion: "Focus on keeping your steps quick and light when you tire.",
      priority: C2.priority,
    });
  }
  return outcome(true, findings);
}

/** C1 and C2 in order. Run/walk runs are judged on running stretches only. */
export function cadenceRules(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome[] {
  return [c1(input, ctx), c2(input, ctx)];
}
