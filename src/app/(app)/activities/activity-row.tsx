import Link from "next/link";
import { ViewTransition } from "@/components/view-transition";
import { VerdictBadge } from "@/components/verdict-badge";
import type { ActivityListRow } from "@/lib/activities/list";
import {
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatLocalDateTime,
  formatPace,
} from "@/lib/format";
import { RouteThumb } from "./route-thumb";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="tnum text-base font-semibold">{value}</dd>
    </div>
  );
}

export function ActivityRow({
  row,
  pieces,
}: {
  row: ActivityListRow;
  /** The visible parts of the route, already clipped by the owner's privacy zones. */
  pieces: [number, number][][];
}) {
  return (
    // Shares its name with the run page's title block, so the card grows into the header.
    <ViewTransition name={`activity-${row.id}`} default="none" share="activity-morph">
      <Link href={`/activities/${row.id}`} className="card lift group flex min-h-11 gap-4 p-4">
        <RouteThumb pieces={pieces} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="truncate text-lg">{row.name}</h2>
            {row.source === "manual" && (
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">
                manual
              </span>
            )}
            {row.verdict && <VerdictBadge verdict={row.verdict} />}
          </div>
          <p className="tnum mt-0.5 text-sm text-muted">
            {formatLocalDateTime(row.started_at, row.utc_offset_min, row.timezone)}
            {row.run_type && <span className="capitalize"> · {row.run_type}</span>}
          </p>
          {/* Fixed columns so the same stat sits in the same place on every row. */}
          <dl className="mt-2 grid max-w-lg grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
            <Stat label="Distance" value={formatDistanceKm(row.distance_m)} />
            <Stat label="Time" value={formatDuration(row.moving_s)} />
            <Stat label="Pace" value={formatPace(row.avg_pace_s_per_km)} />
            <Stat label="Average heart rate" value={formatHr(row.avg_hr)} />
          </dl>
        </div>
      </Link>
    </ViewTransition>
  );
}
