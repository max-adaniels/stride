"use client";

import { useId } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SplitPace } from "@/lib/comparison/load";
import { formatPace } from "@/lib/format";
import { drawIn, usePrefersReducedMotion } from "@/lib/motion";

type Run = { name: string; splits: SplitPace[] };
type Row = { km: number; a: number | null; b: number | null };

const AXIS = { fontSize: 12, fill: "var(--muted)" };
const COLOUR_A = "var(--primary)";
const COLOUR_B = "var(--watch)";

const short = (v: number) => formatPace(v).replace(" /km", "");

/** Every km up to the longer run; the shorter run's line ends where its splits do. */
function rowsOf(a: SplitPace[], b: SplitPace[]): Row[] {
  const kms = [...new Set([...a, ...b].map((s) => s.km))].sort((x, y) => x - y);
  const pace = (splits: SplitPace[], km: number) =>
    splits.find((s) => s.km === km)?.paceSPerKm ?? null;
  return kms.map((km) => ({ km, a: pace(a, km), b: pace(b, km) }));
}

/** Pace per km for two runs on one chart, with the same numbers in a table for screen readers. */
export function OverlayChart({ a, b, height = 240 }: { a: Run; b: Run; height?: number }) {
  const descId = useId();
  const reduced = usePrefersReducedMotion();
  const rows = rowsOf(a.splits, b.splits);
  const missing = [a, b].filter((r) => r.splits.length === 0);

  return (
    <figure className="card p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg">Pace per km</h2>
        <ul aria-label="Lines" className="flex flex-wrap gap-4 text-sm">
          {[
            { run: a, colour: COLOUR_A, dash: false },
            { run: b, colour: COLOUR_B, dash: true },
          ].map(({ run, colour, dash }) => (
            <li key={colour} className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block w-5 border-t-2"
                style={{ borderColor: colour, borderTopStyle: dash ? "dashed" : "solid" }}
              />
              {run.name}
            </li>
          ))}
        </ul>
      </figcaption>
      {missing.map((r, i) => (
        <p key={i} className="text-sm text-muted">
          No splits recorded for {r.name}
        </p>
      ))}
      {rows.length > 0 && (
        <>
          <div
            role="img"
            aria-label="Pace per km, both runs"
            aria-describedby={descId}
            style={{ height }}
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="km"
                  type="number"
                  domain={["dataMin", "dataMax"]}
                  allowDecimals={false}
                  tick={AXIS}
                  stroke="var(--border)"
                  unit=" km"
                />
                <YAxis
                  reversed
                  domain={["auto", "auto"]}
                  tick={AXIS}
                  tickFormatter={short}
                  stroke="var(--border)"
                  width={44}
                />
                <Tooltip
                  isAnimationActive={false}
                  formatter={(v, key) => [`${short(Number(v))} /km`, key === "a" ? a.name : b.name]}
                  labelFormatter={(km) => `km ${km}`}
                  contentStyle={{
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                />
                <Line
                  type="linear"
                  dataKey="a"
                  stroke={COLOUR_A}
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  {...drawIn(reduced)}
                />
                <Line
                  type="linear"
                  dataKey="b"
                  stroke={COLOUR_B}
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls={false}
                  {...drawIn(reduced)}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <table id={descId} className="sr-only">
            <caption>Pace per km</caption>
            <thead>
              <tr>
                <th scope="col">km</th>
                <th scope="col">{a.name}</th>
                <th scope="col">{b.name}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.km}>
                  <th scope="row">{r.km}</th>
                  <td>{r.a == null ? "–" : formatPace(r.a)}</td>
                  <td>{r.b == null ? "–" : formatPace(r.b)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}
