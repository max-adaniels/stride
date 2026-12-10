import { lastFive } from "@/lib/comparison/compare";
import type { EarlierBests } from "@/lib/comparison/load";
import { paceOf } from "@/lib/comparison/match";
import { BEST_NAME, formatBest, newBests } from "@/lib/comparison/view";
import { formatPace } from "@/lib/format";
import { COMPARISON, E1, E2, E3, W3 } from "../config";
import type { AnalysisInput, Evidence, RuleOutcome } from "../types";

const SILENT: RuleOutcome = { assessed: false, findings: [], notAssessed: [] };
const round1 = (n: number) => Math.round(n * 10) / 10;

function e1(own: EarlierBests, earlier: EarlierBests, hasEarlierRun: boolean): RuleOutcome {
  if (!hasEarlierRun) return { ...SILENT };
  const bests = newBests(own, earlier, hasEarlierRun);
  if (bests.length === 0) return { assessed: true, findings: [], notAssessed: [] };
  const evidence: Evidence = {};
  const parts: string[] = [];
  for (const { label, value, previous } of bests) {
    const key = label === "longest" ? "LongestM" : `${label}Seconds`;
    evidence[`best${key}`] = value;
    if (previous != null) evidence[`previous${key}`] = previous;
    const was = previous != null ? ` (was ${formatBest(label, previous)})` : "";
    parts.push(`${BEST_NAME[label]} ${formatBest(label, value)}${was}`);
  }
  return {
    assessed: true,
    findings: [
      {
        code: "E1",
        kind: "strength",
        title: "New personal best",
        explanation: `Your best yet: ${parts.join(", ")}.`,
        evidence,
        suggestion: null,
        priority: E1.priority,
      },
    ],
    notAssessed: [],
  };
}

/** E2 (fitter) and E3 (slower and harder), each one outcome, against the last five similar runs. */
function e2e3(input: AnalysisInput): RuleOutcome[] {
  const { self, history } = input.comparison!;
  const usual = lastFive(history.similar);
  if (!usual) {
    const has = history.similar.filter((r) => paceOf(r) != null).length;
    return [
      {
        assessed: false,
        findings: [],
        notAssessed: [
          {
            area: "comparison",
            reason: `needs ${COMPARISON.minSimilar} similar earlier runs, has ${has}`,
          },
        ],
      },
      { ...SILENT },
    ];
  }
  const thisPace = paceOf(self);
  if (thisPace == null || self.avgHr == null || usual.avgHr == null)
    return [{ ...SILENT }, { ...SILENT }];

  const change = (thisPace - usual.paceSPerKm) / usual.paceSPerKm;
  const hrDiff = self.avgHr - usual.avgHr;
  const evidence: Evidence = {
    thisPace: Math.round(thisPace),
    usualPace: Math.round(usual.paceSPerKm),
    changePercent: round1(Math.abs(change) * 100),
    thisHr: Math.round(self.avgHr),
    usualHr: Math.round(usual.avgHr),
    comparedRuns: usual.count,
  };
  const against = `your last ${usual.count} similar runs (${formatPace(usual.paceSPerKm)} at ${Math.round(usual.avgHr)} bpm)`;

  const fitter =
    change < -COMPARISON.paceNoise - 1e-9 && Math.round(hrDiff) <= 0
      ? [
          {
            code: "E2" as const,
            kind: "strength" as const,
            title: "Faster at the same effort",
            explanation: `You ran ${formatPace(thisPace)} at ${Math.round(self.avgHr)} bpm, ${evidence.changePercent} percent faster than ${against} with no higher heart rate.`,
            evidence,
            suggestion: null,
            priority: E2.priority,
          },
        ]
      : [];
  const harder =
    change > COMPARISON.paceNoise + 1e-9 && Math.round(hrDiff) > COMPARISON.hrNoiseBpm
      ? [
          {
            code: "E3" as const,
            kind: "watch" as const,
            title: "Slower and working harder",
            explanation: `You ran ${formatPace(thisPace)} at ${Math.round(self.avgHr)} bpm, ${evidence.changePercent} percent slower than ${against} with a higher heart rate.`,
            evidence: { ...evidence },
            suggestion:
              "This often comes from tiredness or heat. Consider an easy day or a rest day before your next hard run.",
            priority: E3.priority,
          },
        ]
      : [];
  return [
    { assessed: true, findings: fitter, notAssessed: [] },
    { assessed: true, findings: harder, notAssessed: [] },
  ];
}

function w3(input: AnalysisInput): RuleOutcome {
  const { self, history } = input.comparison!;
  if (!self.isRunWalk || self.running == null) return { ...SILENT };
  const earlier = history.similar.filter((r) => r.isRunWalk && r.running != null);
  const usual = lastFive(earlier);
  if (!usual || usual.runningSharePercent == null) return { ...SILENT };

  const share = round1(self.running.sharePercent);
  const before = round1(usual.runningSharePercent);
  const points = round1(share - before);
  if (Math.abs(points) < COMPARISON.runShareChangePoints - 1e-9) {
    return { assessed: true, findings: [], notAssessed: [] };
  }
  const up = points > 0;
  return {
    assessed: true,
    findings: [
      {
        code: "W3",
        kind: up ? "strength" : "ok",
        title: up ? "Running more of the session" : "Running less of the session",
        explanation: `You ran ${share} percent of the session, ${up ? "up" : "down"} ${Math.abs(points)} points on your last ${usual.count} similar run/walk sessions (${before} percent).`,
        evidence: {
          runningSharePercent: share,
          usualRunningSharePercent: before,
          changePoints: Math.abs(points),
        },
        suggestion: null,
        priority: W3.priority,
      },
    ],
    notAssessed: [],
  };
}

/** E1, E2, E3 and W3. Silent when comparison data was not loaded. Running sports only (caller checks). */
export function comparisonRules(input: AnalysisInput): RuleOutcome[] {
  if (!input.comparison) return [{ ...SILENT }];
  const { ownBests, history } = input.comparison;
  return [e1(ownBests, history.earlierBests, history.hasEarlierRun), ...e2e3(input), w3(input)];
}
