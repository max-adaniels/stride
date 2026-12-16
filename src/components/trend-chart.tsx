"use client";

import { useId } from "react";
import { formatHr, formatPace } from "@/lib/format";
import { drawIn, usePrefersReducedMotion } from "@/lib/motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type TrendRow = {
  label: string;
  partial?: boolean;
  [key: string]: number | string | boolean | null | undefined;
};
export type TrendSeries = { key: string; label: string; colour: string };

/** Named number formats; a name, not a function, so server components can pass it. */
export type ChartFormat = "km" | "count" | "pace" | "hr" | "min" | "eff" | "kg";
const FORMATS: Record<ChartFormat, (v: number) => string> = {
  km: (v) => `${v.toFixed(1)} km`,
  count: (v) => String(Math.round(v)),
  pace: (v) => formatPace(v).replace(" /km", ""),
  hr: (v) => formatHr(v).replace(" bpm", ""),
  min: (v) => `${Math.round(v)} min`,
  eff: (v) => v.toFixed(2),
  kg: (v) => `${v.toFixed(1)} kg`,
};

const AXIS = { fontSize: 12, fill: "var(--muted)" };

/** Y axis width in px. "75.0 kg" needs 60px to stay on one line; the rest fit in 52px. */
export function axisWidth(format: ChartFormat): number {
  return format === "kg" ? 60 : 52;
}
const TOOLTIP = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: 8,
};

const value = (row: TrendRow, key: string): number | null => {
  const v = row[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
};

/**
 * A weekly or monthly chart: bars, stacked bars or a line. The same numbers are in a table for
 * screen readers, so the chart never carries meaning on its own. With `highlightLast`, earlier
 * bars are drawn lighter so the latest one stands out.
 */
export function TrendChart({
  title,
  rows,
  series,
  kind,
  format: formatName,
  reversed = false,
  highlightLast = false,
  height = 200,
  headingLevel = 2,
  overlay,
}: {
  title: string;
  rows: TrendRow[];
  series: TrendSeries[];
  kind: "bar" | "stacked" | "line";
  format: ChartFormat;
  reversed?: boolean;
  highlightLast?: boolean;
  height?: number;
  headingLevel?: 2 | 3;
  /** A second measure drawn as a line on its own right-hand axis (bar charts only). */
  overlay?: TrendSeries & { format: ChartFormat };
}) {
  const descId = useId();
  const reduced = usePrefersReducedMotion();
  const format = FORMATS[formatName];
  const overlayFormat = overlay ? FORMATS[overlay.format] : null;
  const keyed = overlay ? [...series, overlay] : series;
  const formatFor = (key: string) => (overlay && key === overlay.key ? overlayFormat! : format);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const hasData = rows.some((r) =>
    series.some((s) => value(r, s.key) != null && value(r, s.key) !== 0),
  );
  const axes = (
    <>
      <CartesianGrid stroke="var(--border)" vertical={false} />
      <XAxis
        dataKey="label"
        tick={AXIS}
        stroke="var(--border)"
        interval="preserveStartEnd"
        minTickGap={12}
      />
      <YAxis
        reversed={reversed}
        domain={kind === "line" ? ["auto", "auto"] : [0, "auto"]}
        tick={AXIS}
        tickFormatter={(v) => format(Number(v))}
        stroke="var(--border)"
        width={axisWidth(formatName)}
      />
      <Tooltip
        isAnimationActive={false}
        cursor={{ fill: "var(--surface-2)" }}
        formatter={(v, key) => [
          formatFor(String(key))(Number(v)),
          keyed.find((s) => s.key === key)?.label ?? key,
        ]}
        contentStyle={TOOLTIP}
      />
    </>
  );

  return (
    <figure className="card p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <Heading className="text-lg">{title}</Heading>
        {keyed.length > 1 && (
          <ul aria-label="Key" className="flex flex-wrap gap-3 text-sm text-muted">
            {keyed.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block size-3 rounded-sm"
                  style={{ backgroundColor: s.colour }}
                />
                {s.label}
              </li>
            ))}
          </ul>
        )}
      </figcaption>
      {!hasData ? (
        <p className="text-sm text-muted">No data for this range yet.</p>
      ) : (
        <>
          <div role="img" aria-label={title} aria-describedby={descId} style={{ height }}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              {kind === "line" ? (
                <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  {axes}
                  {series.map((s) => (
                    <Line
                      key={s.key}
                      type="linear"
                      dataKey={s.key}
                      stroke={s.colour}
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: s.colour }}
                      connectNulls
                      {...drawIn(reduced)}
                    />
                  ))}
                </LineChart>
              ) : overlay ? (
                <ComposedChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  {axes}
                  <YAxis
                    yAxisId="overlay"
                    orientation="right"
                    domain={["auto", "auto"]}
                    tick={AXIS}
                    tickFormatter={(v) => overlayFormat!(Number(v))}
                    stroke="var(--border)"
                    width={axisWidth(overlay.format)}
                  />
                  {series.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      fill={s.colour}
                      radius={[4, 4, 0, 0]}
                      {...drawIn(reduced)}
                    />
                  ))}
                  <Line
                    yAxisId="overlay"
                    type="linear"
                    dataKey={overlay.key}
                    stroke={overlay.colour}
                    strokeWidth={2}
                    dot={{ r: 2.5, fill: overlay.colour }}
                    connectNulls
                    {...drawIn(reduced)}
                  />
                </ComposedChart>
              ) : (
                <BarChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  {axes}
                  {series.map((s) => (
                    <Bar
                      key={s.key}
                      dataKey={s.key}
                      stackId={kind === "stacked" ? "a" : undefined}
                      fill={s.colour}
                      radius={kind === "stacked" ? 0 : [4, 4, 0, 0]}
                      {...drawIn(reduced)}
                    >
                      {highlightLast &&
                        rows.map((r, i) => (
                          <Cell key={r.label} fillOpacity={i === rows.length - 1 ? 1 : 0.4} />
                        ))}
                    </Bar>
                  ))}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
          <table id={descId} className="sr-only">
            <caption>{title}</caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                {keyed.map((s) => (
                  <th key={s.key} scope="col">
                    {s.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">
                    {r.label}
                    {r.partial ? " (so far)" : ""}
                  </th>
                  {keyed.map((s) => {
                    const v = value(r, s.key);
                    return <td key={s.key}>{v == null ? "–" : formatFor(s.key)(v)}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}
