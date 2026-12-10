import { formatPace } from "@/lib/format";
import type { AnalysisContext, MovingTimeline } from "../context";
import { movingTimeAt, movingTimeline } from "../context";
import { P1, P2, P3, P4 } from "../config";
import type { AnalysisInput, Finding, NotAssessed, RuleOutcome } from "../types";

const NOT_ASSESSED: RuleOutcome = { assessed: false, findings: [], notAssessed: [] };

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function secPerKm(n: number): number {
  return Math.round(n);
}

function cv(values: number[]): number {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance) / mean;
}

function paceWord(input: AnalysisInput): string {
  return input.isRunWalk ? "running pace" : "pace";
}

function p1(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  let paces: number[];
  let limit: number;
  if (input.isRunWalk) {
    const usable = ctx.runningStretches.filter((s) => s.distanceM > 0);
    if (ctx.runningStretches.length === 0) {
      return { ...NOT_ASSESSED, notAssessed: [{ area: "pacing", reason: "not recorded" }] };
    }
    if (usable.length < P1.minStretches) return NOT_ASSESSED;
    paces = usable.map((s) => s.durationS / (s.distanceM / 1000));
    limit = P1.cvMaxStretches;
  } else {
    if (input.splits.length === 0 && !input.stream) {
      const notAssessed: NotAssessed[] = [{ area: "pacing", reason: "not recorded" }];
      return { ...NOT_ASSESSED, notAssessed };
    }
    if (input.distanceM < P1.minDistanceM) return NOT_ASSESSED;
    paces = input.splits
      .slice(1, -1)
      .filter((s) => s.elevationChangeM == null || s.elevationChangeM <= P1.largeAscentM)
      .map((s) => s.paceSPerKm);
    if (paces.length < P1.minSplits) return NOT_ASSESSED;
    limit = P1.cvMax;
  }
  const value = cv(paces);
  if (!Number.isFinite(value)) return NOT_ASSESSED;
  const findings: Finding[] = [];
  if (value < limit) {
    const cvPercent = round1(value * 100);
    const unit = input.isRunWalk ? "running stretches" : "kilometres";
    findings.push({
      code: "P1",
      kind: "strength",
      title: "Steady pacing",
      explanation: `Your ${paceWord(input)} varied by only ${cvPercent} percent across your ${unit}.`,
      evidence: { cvPercent, count: paces.length },
      suggestion: null,
      priority: P1.priority,
    });
  }
  return { assessed: true, findings, notAssessed: [] };
}

/** Second-half change relative to the first, or null when P2 cannot be assessed. */
function halfChange(input: AnalysisInput, ctx: AnalysisContext): number | null {
  if (input.distanceM < P2.minDistanceM || !ctx.halves) return null;
  const { firstPaceSPerKm: first, secondPaceSPerKm: second } = ctx.halves;
  if (!(first > 0) || !Number.isFinite(second)) return null;
  return second / first - 1;
}

function p2(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  const change = halfChange(input, ctx);
  if (change == null || !ctx.halves) return NOT_ASSESSED;
  const findings: Finding[] = [];
  if (change >= P2.watchFrom) {
    const { firstPaceSPerKm: first, secondPaceSPerKm: second } = ctx.halves;
    const changePercent = round1(change * 100);
    findings.push({
      code: "P2",
      kind: change > P2.problemOver ? "problem" : "watch",
      title: "Faded in the second half",
      explanation: `Your ${paceWord(input)} slowed from ${formatPace(first).replace(" /km", "")} to ${formatPace(second)}, ${changePercent} percent slower in the second half.`,
      evidence: {
        firstHalfPace: secPerKm(first),
        secondHalfPace: secPerKm(second),
        changePercent,
      },
      suggestion: "Try starting 10 to 15 seconds per km slower.",
      priority: P2.priority,
    });
  }
  return { assessed: true, findings, notAssessed: [] };
}

function p3(ctx: AnalysisContext): RuleOutcome {
  if (!ctx.halves) return NOT_ASSESSED;
  const { firstPaceSPerKm: first, secondPaceSPerKm: second } = ctx.halves;
  if (!(first > 0) || !Number.isFinite(second)) return NOT_ASSESSED;
  const findings: Finding[] = [];
  const fasterEnough = second <= first * (1 - P3.fasterBy);
  if (fasterEnough && (ctx.drift == null || ctx.drift < P3.maxDrift)) {
    const changePercent = round1((1 - second / first) * 100);
    findings.push({
      code: "P3",
      kind: "strength",
      title: "Negative split",
      explanation: `Your second half was ${changePercent} percent faster than your first, ${formatPace(second)} against ${formatPace(first)}.`,
      evidence: {
        firstHalfPace: secPerKm(first),
        secondHalfPace: secPerKm(second),
        fasterPercent: changePercent,
      },
      suggestion: null,
      priority: P3.priority,
    });
  }
  return { assessed: true, findings, notAssessed: [] };
}

/** Moving-time pace (s/km) over the first fraction of the distance, interpolated from the stream. */
function openingPaceFromStream(input: AnalysisInput, timeline: MovingTimeline): number | null {
  if (input.distanceM <= 0 || timeline.dist.length === 0) return null;
  const startD = timeline.dist[0];
  const target = input.distanceM * P4.openingFraction;
  const end = movingTimeAt(timeline, startD + target);
  if (end == null) return null;
  const pace = (end - timeline.moving[0]) / (target / 1000);
  return pace > 0 && Number.isFinite(pace) ? pace : null;
}

function p4(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome {
  const change = halfChange(input, ctx);
  if (change == null) return NOT_ASSESSED;
  let opening: number | null;
  let average: number;
  if (input.isRunWalk) {
    const first = ctx.runningStretches[0];
    opening = first && first.distanceM > 0 ? first.durationS / (first.distanceM / 1000) : null;
    const time = ctx.runningStretches.reduce((a, s) => a + s.durationS, 0);
    const dist = ctx.runningStretches.reduce((a, s) => a + s.distanceM, 0);
    average = dist > 0 ? time / (dist / 1000) : NaN;
  } else {
    // Both paces use stream moving time so they compare like with like.
    const timeline = input.stream ? movingTimeline(input.stream) : null;
    opening = timeline ? openingPaceFromStream(input, timeline) : null;
    const totalM = timeline && timeline.moving.length > 0 ? timeline.moving.at(-1)! : NaN;
    average = totalM / (input.distanceM / 1000);
  }
  if (opening == null || !(average > 0) || !Number.isFinite(average)) return NOT_ASSESSED;
  const findings: Finding[] = [];
  if (opening < average * (1 - P4.fasterBy) && change >= P2.watchFrom) {
    const fasterPercent = round1((1 - opening / average) * 100);
    findings.push({
      code: "P4",
      kind: "watch",
      title: "Started too fast",
      explanation: `Your opening ${paceWord(input)} of ${formatPace(opening)} was ${fasterPercent} percent faster than your average of ${formatPace(average)}, and you slowed later.`,
      evidence: {
        openingPace: secPerKm(opening),
        averagePace: secPerKm(average),
        fasterPercent,
      },
      suggestion: "Try starting 10 to 15 seconds per km slower.",
      priority: P4.priority,
    });
  }
  return { assessed: true, findings, notAssessed: [] };
}

export function pacingRules(input: AnalysisInput, ctx: AnalysisContext): RuleOutcome[] {
  return [p1(input, ctx), p2(input, ctx), p3(ctx), p4(input, ctx)];
}
