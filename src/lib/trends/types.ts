import type { Evidence, FindingKind } from "@/lib/analysis/types";

/** One running activity, with what Dashboard and Trends need from it. */
export type TrendRun = {
  id: string;
  name: string;
  startedAt: string;
  distanceM: number;
  movingS: number;
  avgHr: number | null;
  /** Seconds in zones 1 to 5, from the last analysis; null when not analysed or no heart rate. */
  zoneSeconds: number[] | null;
  isRunWalk: boolean;
  /** Running stretches only; set for run/walk runs. */
  running: { paceSPerKm: number; avgHr: number | null } | null;
};

/** A week (Monday start) or month of runs. */
export type Bucket = {
  /** First day, YYYY-MM-DD, in the owner's time zone. */
  start: string;
  runs: number;
  distanceM: number;
  movingS: number;
  /** Total moving time over total distance; null with no distance. */
  paceSPerKm: number | null;
  /** Weighted by moving time over runs with heart rate. */
  avgHr: number | null;
  /** Seconds in zones 1 to 5. */
  zoneSeconds: number[];
  /** Mean metres per heartbeat of the runs that have one. */
  efficiency: number | null;
  /** The bucket that contains today, so it is not complete yet. */
  partial: boolean;
};

export type BucketUnit = "week" | "month";

export type PeriodCode = "T1" | "T2" | "T3" | "T4" | "T5";

export type PeriodFinding = {
  code: PeriodCode;
  kind: FindingKind;
  title: string;
  explanation: string;
  suggestion: string | null;
  evidence: Evidence;
  priority: number;
};

export type PeriodResult = {
  /** Completed weeks in the range from the first run's week. */
  completeWeeks: number;
  /** Completed weeks still needed before period coaching starts; null once there are enough. */
  needWeeks: number | null;
  findings: PeriodFinding[];
  notAssessed: { area: string; reason: string }[];
};
