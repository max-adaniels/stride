"use client";

import type { ChartMetric, ChartPoint } from "@/lib/charts/series";
import type { Zone } from "@/lib/hr-zones";
import { MetricChart } from "./metric-chart";

const CHARTS: { metric: ChartMetric; label: string; unit: string }[] = [
  { metric: "pace", label: "Pace", unit: "/km" },
  { metric: "hr", label: "Heart rate", unit: "bpm" },
  { metric: "alt", label: "Elevation (approximate)", unit: "m" },
  { metric: "cad", label: "Cadence", unit: "spm" },
];

export function RunCharts({
  points,
  walking,
  zones,
}: {
  points: ChartPoint[];
  walking: { x1: number; x2: number }[];
  zones: Zone[] | null;
}) {
  const available = CHARTS.filter((c) => points.some((p) => p[c.metric] != null));
  if (available.length === 0) {
    return <p className="text-muted">No chart data recorded</p>;
  }
  return (
    <section className="space-y-4">
      <h2 className="text-xl md:text-[22px]">Charts</h2>
      {available.map((c) => (
        <MetricChart key={c.metric} {...c} points={points} walking={walking} zones={zones} />
      ))}
    </section>
  );
}
