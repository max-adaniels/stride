import { computeZoneSeconds } from "@/lib/activity/zone-seconds";
import { ENGINE_VERSION } from "./config";
import { buildContext } from "./context";
import { cadenceRules } from "./rules/cadence";
import { comparisonRules } from "./rules/comparison";
import { dataQualityRules } from "./rules/data-quality";
import { heartRateRules } from "./rules/heart-rate";
import { pacingRules } from "./rules/pacing";
import { runWalkRules } from "./rules/run-walk";
import type { AnalysisInput, AnalysisResult, NotAssessed, RuleOutcome } from "./types";
import { applyD1Downgrade, verdictFor } from "./verdict";

const AREA_ORDER: NotAssessed["area"][] = [
  "pacing",
  "heart rate",
  "effort",
  "cadence",
  "GPS",
  "comparison",
];

function zoneSecondsFor(input: AnalysisInput): number[] | null {
  const { stream, zones } = input;
  if (!stream || !zones || !stream.hr.some((h) => h != null)) return null;
  return computeZoneSeconds(stream, zones).map(Math.round);
}

/** Runs every rule and produces the verdict. Pure: same input gives a deep-equal result. */
export function analyseActivity(input: AnalysisInput): AnalysisResult {
  const hrZoneSeconds = zoneSecondsFor(input);
  const ctx = buildContext(input);

  const outcomes: RuleOutcome[] = ctx.isRunning
    ? [
        ...pacingRules(input, ctx),
        ...heartRateRules(input, ctx, hrZoneSeconds),
        ...cadenceRules(input, ctx),
        ...runWalkRules(input, ctx),
        ...comparisonRules(input),
        ...dataQualityRules(input),
      ]
    : dataQualityRules(input);

  const assessedCount = outcomes.filter((o) => o.assessed).length;
  const findings = applyD1Downgrade(outcomes.flatMap((o) => o.findings)).sort(
    (a, b) => a.priority - b.priority || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
  );

  const seen = new Set<string>();
  const notAssessed = outcomes
    .flatMap((o) => o.notAssessed)
    .filter((n) => (seen.has(n.area) ? false : (seen.add(n.area), true)))
    .sort((a, b) => AREA_ORDER.indexOf(a.area) - AREA_ORDER.indexOf(b.area));

  return {
    verdict: verdictFor(findings, assessedCount, input),
    findings,
    notAssessed,
    hrZoneSeconds,
    engineVersion: ENGINE_VERSION,
  };
}
