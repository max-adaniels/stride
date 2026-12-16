"use client";

import { useId } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { describeSeries } from "@/lib/charts/summary";
import { yDomain, type ChartMetric, type ChartPoint } from "@/lib/charts/series";
import { formatPace } from "@/lib/format";
import type { Zone } from "@/lib/hr-zones";
import { ZONE_COLOURS } from "@/lib/map/colour-route";
import { drawIn, usePrefersReducedMotion } from "@/lib/motion";
import { useHover } from "./hover-context";

type Props = {
  metric: ChartMetric;
  label: string;
  unit: string;
  points: ChartPoint[];
  walking: { x1: number; x2: number }[];
  zones?: Zone[] | null;
  height?: number;
};

const AXIS = { fontSize: 12, fill: "var(--muted)" };

function formatValue(metric: ChartMetric, v: number): string {
  return metric === "pace" ? formatPace(v).replace(" /km", "") : String(Math.round(v));
}

export function MetricChart({ metric, label, unit, points, walking, zones, height = 200 }: Props) {
  const descId = useId();
  const { hoverDistM, setHoverDistM } = useHover();
  const reduced = usePrefersReducedMotion();
  const domain = yDomain(points, metric);

  if (!domain) {
    return <p className="text-muted">{describeSeries(points, metric, label)}</p>;
  }

  const summary = describeSeries(points, metric, label);

  return (
    <figure className="card p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg">{label}</h3>
        {walking.length > 0 && <span className="text-xs text-muted">Shaded: walking</span>}
      </figcaption>
      <div role="img" aria-label={`${label} chart`} aria-describedby={descId} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart
            data={points}
            margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
            onMouseMove={(state) => {
              const i = Number(state?.activeTooltipIndex);
              setHoverDistM(Number.isInteger(i) && points[i] ? points[i].distM : null);
            }}
            onMouseLeave={() => setHoverDistM(null)}
          >
            <CartesianGrid stroke="var(--border)" vertical={false} />
            {walking.map((w, i) => (
              <ReferenceArea
                key={i}
                x1={w.x1}
                x2={w.x2}
                fill="var(--surface-2)"
                fillOpacity={1}
                ifOverflow="hidden"
              />
            ))}
            {metric === "hr" &&
              zones?.map((z) => (
                <ReferenceArea
                  key={z.zone}
                  y1={z.minBpm}
                  y2={z.maxBpm + 1}
                  fill={ZONE_COLOURS[z.zone]}
                  fillOpacity={0.12}
                  ifOverflow="hidden"
                />
              ))}
            <XAxis
              dataKey="distM"
              type="number"
              domain={[0, "dataMax"]}
              tick={AXIS}
              tickFormatter={(m: number) => `${(m / 1000).toFixed(1)}`}
              stroke="var(--border)"
              unit=" km"
            />
            <YAxis
              domain={domain}
              allowDataOverflow
              reversed={metric === "pace"}
              tick={AXIS}
              tickFormatter={(v: number) => formatValue(metric, v)}
              stroke="var(--border)"
              width={44}
            />
            <Tooltip
              isAnimationActive={false}
              formatter={(v) => [`${formatValue(metric, Number(v))} ${unit}`, label]}
              labelFormatter={(m) => `${(Number(m) / 1000).toFixed(2)} km`}
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: 8,
              }}
            />
            {hoverDistM != null && (
              <ReferenceLine x={hoverDistM} stroke="var(--ink)" strokeDasharray="3 3" />
            )}
            <Line
              type="linear"
              dataKey={metric}
              stroke="var(--primary)"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              {...drawIn(reduced)}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p id={descId} className="sr-only">
        {summary}
      </p>
    </figure>
  );
}
