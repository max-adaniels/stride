import { D1, D2 } from "../config";
import type { AnalysisInput, Evidence, Finding, RuleOutcome } from "../types";

const EPS = 1e-9;

function outcome(findings: Finding[] = []): RuleOutcome {
  // Data-quality rules never count toward the assessed total.
  return { assessed: false, findings, notAssessed: [] };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function d1(input: AnalysisInput): RuleOutcome {
  const stream = input.stream;
  if (!stream) return outcome();
  const { t, hr, cad } = stream;
  const walks = input.isRunWalk ? input.segments.filter((s) => s.kind !== "run") : null;
  let lockSeconds = 0;
  let jumps = 0;
  for (let i = 0; i + 1 < t.length; i++) {
    const dt = t[i + 1] - t[i];
    if (dt <= 0) continue;
    const h = hr[i];
    const c = cad[i];
    // On run/walk runs only walk samples count: HR stays high in walk breaks while cadence drops, but running HR and cadence are naturally close.
    const counts =
      walks == null ||
      walks.some((s) => t[i] >= s.startOffsetS && t[i] < s.startOffsetS + s.durationS);
    if (counts && h != null && c != null && c > 0 && Math.abs(h - c) <= D1.lockWithinBpm + EPS) {
      lockSeconds += dt;
    }
    const next = hr[i + 1];
    if (dt <= 1 + EPS && h != null && next != null && Math.abs(next - h) > D1.jumpBpm + EPS) {
      jumps += 1;
    }
  }
  const locked = lockSeconds > D1.lockMinS + EPS;
  const jumpy = jumps >= D1.jumpMinCount;
  if (!locked && !jumpy) return outcome();
  const evidence: Evidence = {};
  const reasons: string[] = [];
  if (locked) {
    evidence.lockSeconds = Math.round(lockSeconds);
    reasons.push(
      `your heart rate matched your cadence within ${D1.lockWithinBpm} bpm for ${Math.round(lockSeconds)} seconds`,
    );
  }
  if (jumpy) {
    evidence.hrJumps = jumps;
    reasons.push(`it jumped by more than ${D1.jumpBpm} bpm in a second ${jumps} times`);
  }
  return outcome([
    {
      code: "D1",
      kind: "info",
      title: "Heart-rate data looks doubtful",
      explanation: `On this run ${reasons.join(" and ")}. Treat the heart-rate findings with caution.`,
      evidence,
      suggestion: "Check the watch fits snugly, or try a chest strap, if this keeps happening.",
      priority: D1.priority,
    },
  ]);
}

function d2(input: AnalysisInput): RuleOutcome {
  const stream = input.stream;
  if (!input.hasGps || !stream) return outcome();
  const { t, lat } = stream;
  let total = 0;
  let gap = 0;
  for (let i = 0; i + 1 < t.length; i++) {
    const dt = t[i + 1] - t[i];
    if (dt <= 0 || dt > D2.maxIntervalS) continue;
    total += dt;
    if (lat[i] == null) gap += dt;
  }
  if (total <= 0) return outcome();
  const share = gap / total;
  if (share <= D2.gapShareOver + EPS) return outcome();
  const gapPercent = round1(share * 100);
  return outcome([
    {
      code: "D2",
      kind: "info",
      title: "GPS signal dropped out",
      explanation: `Your GPS had no position for ${gapPercent} percent of this run, so distance and pace may be off.`,
      evidence: { gapPercent },
      suggestion: null,
      priority: D2.priority,
    },
  ]);
}

/** D1 and D2 in order. Both always return `assessed: false`. */
export function dataQualityRules(input: AnalysisInput): RuleOutcome[] {
  return [d1(input), d2(input)];
}
