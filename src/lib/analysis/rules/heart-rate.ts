import type { AnalysisContext } from "../context";
import { H1, H2, H3, H4 } from "../config";
import type { AnalysisInput, Finding, NotAssessed, RuleOutcome } from "../types";

const EPS = 1e-9;

function outcome(assessed: boolean, findings: Finding[] = [], notAssessed: NotAssessed[] = []) {
  return { assessed, findings, notAssessed } satisfies RuleOutcome;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function percent(share: number): number {
  return round1(share * 100);
}

function hasHr(input: AnalysisInput): boolean {
  return !!input.stream && input.stream.hr.some((v) => v != null);
}

function h1(ctx: AnalysisContext): RuleOutcome {
  const drift = ctx.drift;
  if (drift == null || !Number.isFinite(drift)) return outcome(false);
  const driftPercent = percent(drift);
  const base = { code: "H1" as const, evidence: { driftPercent }, priority: H1.priority };
  const findings: Finding[] = [];
  if (drift < H1.strengthUnder) {
    findings.push({
      ...base,
      kind: "strength",
      title: "Steady heart rate",
      explanation: `Your heart rate stayed steady for the pace you held (drift ${driftPercent}%).`,
      suggestion: null,
    });
  } else if (drift >= H1.watchFrom - EPS) {
    const problem = drift > H1.problemOver + EPS;
    findings.push({
      ...base,
      kind: problem ? "problem" : "watch",
      title: "Heart rate drifted up",
      explanation: `Your heart rate rose ${driftPercent} percent for the same pace between the first and second half.`,
      suggestion: "Try more easy aerobic running, hydration, and slower pacing on hot days.",
    });
  }
  return outcome(true, findings);
}

type ZoneRule = (zones: number[], total: number, runType: string) => Finding[];

function h2(zones: number[], total: number, runType: string): Finding[] {
  const share = (zones[2] + zones[3] + zones[4]) / total;
  if (share <= H2.watchOver + EPS) return [];
  return [
    {
      code: "H2",
      kind: share > H2.problemOver + EPS ? "problem" : "watch",
      title: `${runType.charAt(0).toUpperCase()}${runType.slice(1)} run went too hard`,
      explanation: `You spent ${percent(share)} percent of this ${runType} run in zone 3 or above.`,
      evidence: { zone3PlusPercent: percent(share), runType },
      suggestion: "Slow down so easy runs feel conversational.",
      priority: H2.priority,
    },
  ];
}

function h3(zones: number[], total: number, runType: string): Finding[] {
  const share = (zones[3] + zones[4]) / total;
  if (share >= H3.watchUnder - EPS) return [];
  return [
    {
      code: "H3",
      kind: "watch",
      title: "Hard run was not very hard",
      explanation: `You spent only ${percent(share)} percent of this ${runType} run in zones 4 and 5.`,
      evidence: { zone4PlusPercent: percent(share), runType },
      suggestion: "Push the hard parts a little harder next time.",
      priority: H3.priority,
    },
  ];
}

function h4(zones: number[], total: number, runType: string): Finding[] {
  const share = (zones[0] + zones[1]) / total;
  if (share < H4.strengthFrom - EPS) return [];
  return [
    {
      code: "H4",
      kind: "strength",
      title: "Well-judged easy run",
      explanation: `You spent ${percent(share)} percent of this easy run in zones 1 and 2.`,
      evidence: { zone1And2Percent: percent(share), runType },
      suggestion: null,
      priority: H4.priority,
    },
  ];
}

const ZONE_RULES: { types: readonly string[]; run: ZoneRule }[] = [
  { types: H2.types, run: h2 },
  { types: H3.types, run: h3 },
  { types: H4.types, run: h4 },
];

/** H1 to H4 in order. Assumes a running sport; the orchestrator filters others. */
export function heartRateRules(
  input: AnalysisInput,
  ctx: AnalysisContext,
  zoneSeconds: number[] | null,
): RuleOutcome[] {
  if (!hasHr(input)) {
    return [
      outcome(false, [], [{ area: "heart rate", reason: "not recorded" }]),
      outcome(false),
      outcome(false),
      outcome(false),
    ];
  }
  const zoneOutcomes: RuleOutcome[] = ZONE_RULES.map(() => outcome(false));
  const runType = input.runType;
  if (runType == null) {
    zoneOutcomes[0].notAssessed.push({ area: "effort", reason: "no run type set" });
  } else if (zoneSeconds == null) {
    if (ZONE_RULES.some((r) => r.types.includes(runType))) {
      zoneOutcomes[0].notAssessed.push({
        area: "heart rate",
        reason: "no maximum heart rate set",
      });
    }
  } else {
    const total = zoneSeconds.reduce((a, b) => a + b, 0);
    if (total > 0) {
      ZONE_RULES.forEach((r, i) => {
        if (r.types.includes(runType))
          zoneOutcomes[i] = outcome(true, r.run(zoneSeconds, total, runType));
      });
    }
  }
  return [h1(ctx), ...zoneOutcomes];
}
