import type { SegmentRow } from "@/lib/activities/detail";
import { formatDuration, formatPace, paceFromSpeed } from "@/lib/format";
import { DataTable, cellClass, count, firstCellClass } from "./data-table";

const LABEL: Record<string, string> = { run: "Run", walk: "Walk", stand: "Stand", other: "Other" };

/** "24 segments · 72% running by time"; the share is left out when no time was recorded. */
export function segmentsSummary(segments: SegmentRow[]): string {
  const total = segments.reduce((sum, s) => sum + s.duration_s, 0);
  const running = segments.reduce((sum, s) => sum + (s.kind === "run" ? s.duration_s : 0), 0);
  const n = count(segments.length, "segment");
  return total > 0 ? `${n} · ${Math.round((running / total) * 100)}% running by time` : n;
}

export function SegmentsTable({ segments }: { segments: SegmentRow[] }) {
  if (segments.length === 0) return null;
  return (
    <DataTable
      heading="Run and walk segments"
      summary={segmentsSummary(segments)}
      caption="Run and walk segments detected by the watch"
      columns={["Type", "Time", "Distance", "Pace", "Heart rate", "Cadence"]}
    >
      {segments.map((s, i) => (
        <tr key={s.segment_index} className={i % 2 ? "bg-surface-2" : "bg-surface"}>
          <th scope="row" className={`${firstCellClass} text-left`}>
            {LABEL[s.kind] ?? s.kind}
          </th>
          <td className={cellClass}>{formatDuration(s.duration_s)}</td>
          <td className={cellClass}>{Math.round(s.distance_m)} m</td>
          <td className={cellClass}>{formatPace(paceFromSpeed(s.avg_speed_mps))}</td>
          <td className={cellClass}>{s.avg_hr != null ? `${s.avg_hr} bpm` : "–"}</td>
          <td className={cellClass}>
            {s.avg_cadence_spm != null ? `${s.avg_cadence_spm} spm` : "–"}
          </td>
        </tr>
      ))}
    </DataTable>
  );
}
