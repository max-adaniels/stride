import {
  D1_DOWNGRADE_CODES,
  D1_DOWNGRADE_SENTENCE,
  MIN_ASSESSED,
  MIN_DISTANCE_M,
  MIN_MOVING_S,
} from "./config";
import type { AnalysisInput, Finding, Verdict } from "./types";

export function verdictFor(
  findings: Finding[],
  assessedCount: number,
  input: AnalysisInput,
): Verdict {
  if (
    assessedCount < MIN_ASSESSED ||
    input.distanceM < MIN_DISTANCE_M ||
    input.movingS < MIN_MOVING_S
  ) {
    return "not_enough_data";
  }
  if (findings.some((f) => f.kind === "problem")) return "needs_attention";
  const strengths = findings.filter((f) => f.kind === "strength").length;
  const concerns = findings.some((f) => f.kind === "watch");
  if (strengths >= 2 && !concerns) return "strong";
  return "solid";
}

/** When D1 is present, H1/H2/W2 problems become watches: the heart-rate data may be wrong. */
export function applyD1Downgrade(findings: Finding[]): Finding[] {
  if (!findings.some((f) => f.code === "D1")) return findings;
  return findings.map((f) =>
    f.kind === "problem" && (D1_DOWNGRADE_CODES as readonly string[]).includes(f.code)
      ? { ...f, kind: "watch", explanation: `${f.explanation} ${D1_DOWNGRADE_SENTENCE}` }
      : f,
  );
}
