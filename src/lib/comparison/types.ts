export type BestLabel = "1km" | "1mi" | "5km" | "10km" | "longest";

/** One run's stored summary numbers, as comparisons need them. */
export type RunSummary = {
  id: string;
  name: string;
  startedAt: string;
  sport: string;
  distanceM: number;
  movingS: number;
  avgHr: number | null;
  avgCadenceSpm: number | null;
  startLat: number | null;
  startLng: number | null;
  isRunWalk: boolean;
  /** Running stretches only; set for run/walk runs. */
  running: { paceSPerKm: number; sharePercent: number; avgHr: number | null } | null;
};

/** The last few similar runs rolled into one. */
export type Aggregate = {
  count: number;
  paceSPerKm: number;
  avgHr: number | null;
  avgCadenceSpm: number | null;
  runningSharePercent: number | null;
};

export type Metric =
  | "time"
  | "pace"
  | "heartRate"
  | "efficiency"
  | "cadence"
  | "runningPace"
  | "runningShare"
  | "runningHr";

export type MetricRow = {
  metric: Metric;
  thisValue: number | null;
  otherValue: number | null;
  text: string;
};
