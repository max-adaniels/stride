import { formatCadence, formatDuration, formatHr, formatPace } from "@/lib/format";
import type { MetricRow } from "./types";

export const METRIC_LABEL: Record<MetricRow["metric"], string> = {
  pace: "Pace",
  time: "Time",
  heartRate: "Heart rate",
  efficiency: "Efficiency",
  cadence: "Cadence",
  runningPace: "Running pace",
  runningShare: "Running share",
  runningHr: "Running heart rate",
};

export function formatMetricValue(metric: MetricRow["metric"], v: number): string {
  switch (metric) {
    case "pace":
    case "runningPace":
      return formatPace(v);
    case "time":
      return formatDuration(v);
    case "heartRate":
    case "runningHr":
      return formatHr(v);
    case "efficiency":
      return `${v.toFixed(2)} m per beat`;
    case "cadence":
      return formatCadence(v);
    case "runningShare":
      return `${Math.round(v)}%`;
  }
}

/** "1 Dec", in UTC so server and browser agree. */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
