import { formatPace } from "@/lib/format";
import type { ChartMetric, ChartPoint } from "./series";

const km = (m: number) => (m / 1000).toFixed(1);
const bare = (pace: number) => formatPace(pace).replace(" /km", "");

/** Plain-text summary of a chart's data, for screen readers. */
export function describeSeries(points: ChartPoint[], metric: ChartMetric, label: string): string {
  const valid = points.filter((p) => p[metric] != null);
  if (valid.length === 0) return `No ${label.toLowerCase()} data recorded`;

  const value = (p: ChartPoint) => p[metric] as number;
  let min = valid[0];
  let max = valid[0];
  for (const p of valid) {
    if (value(p) < value(min)) min = p;
    if (value(p) > value(max)) max = p;
  }

  if (metric === "pace") {
    return `${label} ranged from ${bare(value(min))} to ${bare(value(max))} per km; slowest at km ${km(max.distM)}`;
  }
  const unit = { hr: "bpm", alt: "m", cad: "spm" }[metric];
  return `${label} ranged from ${Math.round(value(min))} to ${Math.round(value(max))} ${unit}; highest at km ${km(max.distM)}`;
}
