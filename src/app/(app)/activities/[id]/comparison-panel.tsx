import Link from "next/link";
import { COMPARISON } from "@/lib/analysis/config";
import {
  METRIC_LABEL as LABEL,
  formatMetricValue as formatValue,
  shortDate,
} from "@/lib/comparison/format";
import type { MetricRow, RunSummary } from "@/lib/comparison/types";
import { BEST_NAME, formatBest, type ComparisonView } from "@/lib/comparison/view";
import { formatDuration } from "@/lib/format";

/** "6:00 → 5:50 /km · 2.8% faster": the earlier value, this run's value, and what the change means. */
function rowText(r: MetricRow): string {
  if (r.thisValue == null || r.otherValue == null) return r.text;
  const before = formatValue(r.metric, r.otherValue);
  const now = formatValue(r.metric, r.thisValue);
  const pace = r.metric === "pace" || r.metric === "runningPace";
  const pair = pace ? `${before.replace(" /km", "")} → ${now}` : `${before} → ${now}`;
  return `${pair} · ${r.text}`;
}

function Block({
  id,
  heading,
  rows,
  compareHref,
  run,
}: {
  id: string;
  heading: string;
  rows: MetricRow[];
  compareHref?: string;
  run?: RunSummary;
}) {
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h3 id={id} className="text-base font-bold">
        {heading}
      </h3>
      {run && (
        <p className="text-sm text-muted">
          {run.name}, {shortDate(run.startedAt)}
        </p>
      )}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {rows.map((r) => (
          <div key={r.metric} className="contents">
            <dt className="text-muted">{LABEL[r.metric]}</dt>
            <dd>{rowText(r)}</dd>
          </div>
        ))}
      </dl>
      {compareHref && run && (
        <Link href={compareHref} className="text-sm underline underline-offset-2">
          Compare with {run.name}, {shortDate(run.startedAt)}
        </Link>
      )}
    </section>
  );
}

function needMore(count: number): string | null {
  if (count === 0) {
    return "No similar earlier runs yet. Comparisons start after your next run of about this distance.";
  }
  if (count < COMPARISON.minSimilar) {
    const more = COMPARISON.minSimilar - count;
    return `${count} similar earlier run. ${more === 1 ? "One more is" : `${more} more are`} needed for the ${COMPARISON.lastN}-run average.`;
  }
  return null;
}

/** How this run compares with similar earlier runs, its personal bests and same-route times. */
export function ComparisonPanel({
  activityId,
  view,
}: {
  activityId: string;
  view: ComparisonView | null;
}) {
  if (!view) return null;
  const href = (other: RunSummary) => `/compare?a=${activityId}&b=${other.id}`;
  const missing = needMore(view.similarCount);
  const route = view.route;
  return (
    <section
      aria-labelledby="comparison-heading"
      className="space-y-5 rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6"
    >
      <h2 id="comparison-heading" className="text-xl md:text-[22px]">
        Compared with earlier runs
      </h2>

      {view.personalBests.length > 0 && (
        <ul className="space-y-1">
          {view.personalBests.map((b) => (
            <li key={b.label} className="font-semibold">
              New personal best: {BEST_NAME[b.label]} {formatBest(b.label, b.value)}
              {b.previous != null && ` (was ${formatBest(b.label, b.previous)})`}
            </li>
          ))}
        </ul>
      )}

      {missing && <p className="text-muted">{missing}</p>}

      {route && (
        <p>
          Same route: {route.count} earlier {route.count === 1 ? "run" : "runs"}. Your time{" "}
          {formatDuration(view.selfMovingS)}, fastest before {formatDuration(route.fastest.movingS)}
          , last time {formatDuration(route.recent.movingS)}.
        </p>
      )}

      {view.recent && (
        <Block
          id="cmp-recent"
          heading="vs most recent similar run"
          rows={view.recent.rows}
          run={view.recent.run}
          compareHref={href(view.recent.run)}
        />
      )}
      {view.best && (
        <Block
          id="cmp-best"
          heading="vs best similar run"
          rows={view.best.rows}
          run={view.best.run}
          compareHref={href(view.best.run)}
        />
      )}
      {view.lastFive && (
        <Block
          id="cmp-last"
          heading={`vs last ${view.lastFive.aggregate.count} average`}
          rows={view.lastFive.rows}
        />
      )}
    </section>
  );
}
