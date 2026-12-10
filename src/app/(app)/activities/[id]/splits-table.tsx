import type { SplitRow } from "@/lib/activities/detail";
import { formatDistanceKm, formatDuration, formatPace } from "@/lib/format";
import { DataTable, cellClass, firstCellClass } from "./data-table";
import { SplitSelectButton } from "./split-select-button";

const MIN_FULL_SPLIT_M = 500;

const label = (s: SplitRow) =>
  s.distance_m < 990 ? (s.distance_m / 1000).toFixed(2) : String(s.split_index);

/** Fastest and slowest full splits. A short final split would always look fastest or slowest, so it is left out. */
function extremes(splits: SplitRow[]): { fastest: SplitRow; slowest: SplitRow } | null {
  const eligible = splits.filter((s) => s.distance_m >= MIN_FULL_SPLIT_M);
  if (eligible.length < 2) return null;
  return {
    fastest: eligible.reduce((a, b) => (b.pace_s_per_km < a.pace_s_per_km ? b : a)),
    slowest: eligible.reduce((a, b) => (b.pace_s_per_km > a.pace_s_per_km ? b : a)),
  };
}

/** "6.42 km · fastest 7:02 /km". */
export function splitsSummary(splits: SplitRow[]): string {
  const km = formatDistanceKm(splits.reduce((sum, s) => sum + s.distance_m, 0));
  const ext = extremes(splits);
  return ext ? `${km} · fastest ${formatPace(ext.fastest.pace_s_per_km)}` : km;
}

export function SplitsTable({ splits, mapKms }: { splits: SplitRow[]; mapKms?: number[] }) {
  if (splits.length === 0) return null;
  const ext = extremes(splits);
  const fastest = ext?.fastest.split_index ?? null;
  const slowest = ext?.slowest.split_index ?? null;

  return (
    <DataTable
      heading="Splits"
      summary={splitsSummary(splits)}
      defaultOpen
      clearKmOnClose
      caption="Kilometre splits"
      columns={["Km", "Time", "Pace", "Heart rate", "Cadence", "Elevation"]}
    >
      {splits.map((s, i) => (
        <tr key={s.split_index} className={i % 2 ? "bg-surface-2" : "bg-surface"}>
          <th scope="row" className={`${firstCellClass} text-left`}>
            {mapKms && !mapKms.includes(s.split_index) ? (
              <span className="inline-flex min-h-11 min-w-11 items-center justify-center px-3 font-semibold">
                {label(s)}
              </span>
            ) : (
              <SplitSelectButton km={s.split_index} label={label(s)} />
            )}
            {s.split_index === fastest && (
              <span className="ml-2 rounded-full bg-strength/15 px-2 py-0.5 text-xs font-semibold text-strength">
                Fastest
              </span>
            )}
            {s.split_index === slowest && (
              <span className="ml-2 rounded-full bg-watch/15 px-2 py-0.5 text-xs font-semibold text-watch">
                Slowest
              </span>
            )}
          </th>
          <td className={cellClass}>{formatDuration(s.duration_s)}</td>
          <td className={cellClass}>{formatPace(s.pace_s_per_km)}</td>
          <td className={cellClass}>{s.avg_hr != null ? `${s.avg_hr} bpm` : "–"}</td>
          <td className={cellClass}>
            {s.avg_cadence_spm != null ? `${s.avg_cadence_spm} spm` : "–"}
          </td>
          <td className={cellClass}>
            {s.elevation_change_m != null
              ? `${s.elevation_change_m > 0 ? "+" : ""}${Math.round(s.elevation_change_m)} m`
              : "–"}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
