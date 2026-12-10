import type { LapRow } from "@/lib/activities/detail";
import { formatDistanceKm, formatDuration, formatPace } from "@/lib/format";
import { DataTable, cellClass, count, firstCellClass } from "./data-table";

export const lapsSummary = (laps: LapRow[]) => count(laps.length, "lap");

export function LapsTable({ laps }: { laps: LapRow[] }) {
  if (laps.length === 0) return null;
  return (
    <DataTable
      heading="Laps"
      summary={lapsSummary(laps)}
      caption="Laps recorded by the watch"
      columns={["Lap", "Distance", "Time", "Pace", "Heart rate", "Cadence"]}
    >
      {laps.map((l, i) => (
        <tr key={l.lap_index} className={i % 2 ? "bg-surface-2" : "bg-surface"}>
          <th scope="row" className={`${firstCellClass} text-left`}>
            {l.lap_index + 1}
          </th>
          <td className={cellClass}>{formatDistanceKm(l.distance_m)}</td>
          <td className={cellClass}>{formatDuration(l.duration_s)}</td>
          <td className={cellClass}>
            {l.distance_m > 0 ? formatPace((l.duration_s / l.distance_m) * 1000) : "–"}
          </td>
          <td className={cellClass}>{l.avg_hr != null ? `${l.avg_hr} bpm` : "–"}</td>
          <td className={cellClass}>
            {l.avg_cadence_spm != null ? `${l.avg_cadence_spm} spm` : "–"}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
