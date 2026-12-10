import type { RunType } from "@/lib/activities/filters";
import type { Stream } from "@/lib/activity/types";
import type { Zone } from "@/lib/hr-zones";
import type { EarlierBests, History } from "@/lib/comparison/load";
import type { RunSummary } from "@/lib/comparison/types";

export type FindingKind = "strength" | "ok" | "watch" | "problem" | "info";
/** Identical to the union in src/components/verdict-badge.tsx. */
export type Verdict = "strong" | "solid" | "needs_attention" | "not_enough_data";
export type RuleCode =
  | "P1"
  | "P2"
  | "P3"
  | "P4"
  | "H1"
  | "H2"
  | "H3"
  | "H4"
  | "C1"
  | "C2"
  | "D1"
  | "D2"
  | "W1"
  | "W2"
  | "W3"
  | "E1"
  | "E2"
  | "E3";
export type Evidence = Record<string, number | string>;
export type Finding = {
  code: RuleCode;
  kind: FindingKind;
  title: string;
  explanation: string;
  evidence: Evidence;
  suggestion: string | null;
  priority: number;
};
export type NotAssessedArea = "pacing" | "heart rate" | "effort" | "cadence" | "GPS" | "comparison";
export type NotAssessed = { area: NotAssessedArea; reason: string };
export type AnalysisSegment = {
  kind: "run" | "walk" | "stand" | "other";
  startOffsetS: number;
  durationS: number;
  distanceM: number;
  avgHr: number | null;
  avgCadenceSpm: number | null;
};
export type AnalysisSplit = {
  distanceM: number;
  durationS: number;
  paceSPerKm: number;
  elevationChangeM: number | null;
};
export type AnalysisInput = {
  sport: string;
  runType: RunType | null;
  source: "fit" | "gpx" | "tcx" | "manual";
  distanceM: number;
  movingS: number;
  isRunWalk: boolean;
  hasGps: boolean;
  segments: AnalysisSegment[];
  splits: AnalysisSplit[];
  stream: Stream | null;
  zones: Zone[] | null;
  maxHr: number | null;
  /** Earlier runs for E1-E3 and W3; null when not loaded (then those rules stay silent). */
  comparison: { self: RunSummary; ownBests: EarlierBests; history: History } | null;
};
export type RuleOutcome = { assessed: boolean; findings: Finding[]; notAssessed: NotAssessed[] };
export type AnalysisResult = {
  verdict: Verdict;
  findings: Finding[];
  notAssessed: NotAssessed[];
  hrZoneSeconds: number[] | null;
  engineVersion: string;
};
