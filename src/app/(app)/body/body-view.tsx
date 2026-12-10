import Link from "next/link";
import { TrendChart } from "@/components/trend-chart";
import type { BodyDetails, BodyEntry } from "@/lib/body/types";
import { weightSeries } from "@/lib/body/weight";
import { bucketLabel } from "@/lib/trends/format";
import { RANGES, type Range, type RangeKey } from "@/lib/trends/range";
import { DetailsForm } from "./details-form";
import { EntriesTable } from "./entries-table";
import { MeasurementForm } from "./measurement-form";
import { RhrSuggestion } from "./rhr-suggestion";

const CARD =
  "rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6";

const OVER: Record<RangeKey, string> = {
  "4w": "over 4 weeks",
  "12w": "over 12 weeks",
  "1y": "over 1 year",
  all: "since your first entry",
};

export type BodyViewData = {
  timeZone: string;
  today: string;
  userId: string;
  range: Range;
  details: BodyDetails;
  /** Newest first. */
  entries: BodyEntry[];
  suggestion: { entryId: string; value: number } | null;
};

/** "8 Dec", or "8 Dec 2025" when the chart spans years, so every point's label is unique. */
function chartLabel(date: string, withYear: boolean): string {
  return withYear ? `${bucketLabel(date, "week")} ${date.slice(0, 4)}` : bucketLabel(date, "week");
}

/** A signed change, with a real minus sign; never coloured as good or bad. */
function changeText(kg: number, range: RangeKey): string {
  const sign = kg > 0 ? "+" : kg < 0 ? "−" : "±";
  return `${sign}${Math.abs(kg).toFixed(1)} kg ${OVER[range]}`;
}

function RangeNav({ current }: { current: RangeKey }) {
  return (
    <nav aria-label="Range">
      <ul className="flex flex-wrap gap-1 rounded-lg bg-surface-2 p-1">
        {RANGES.map((r) => (
          <li key={r.key}>
            <Link
              href={`/body?range=${r.key}`}
              aria-current={r.key === current ? "page" : undefined}
              className={`block rounded-md px-3 py-1.5 text-sm font-semibold ${
                r.key === current ? "bg-primary text-on-primary" : "text-muted hover:text-ink"
              }`}
            >
              {r.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** The Body page: details, the measurement log and the weight chart. Records only; no targets. */
export function BodyView({ data }: { data: BodyViewData }) {
  const { today, userId, range, details, entries, suggestion } = data;
  const series = weightSeries(entries, range);
  const spansYears =
    series.rows.length > 0 &&
    series.rows[0].date.slice(0, 4) !== series.rows.at(-1)!.date.slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl md:text-[28px]">Body</h1>
        <Link href="/settings" className="text-sm font-semibold text-primary hover:underline">
          Settings
        </Link>
      </div>

      {/* Always rendered, so a re-check it started survives the refresh that removes the suggestion. */}
      <RhrSuggestion userId={userId} suggestion={suggestion} />

      {entries.length === 0 && <p>Log your weight to see how it changes over time.</p>}

      <section aria-labelledby="add-heading" className={`${CARD} space-y-4`}>
        <h2 id="add-heading" className="text-xl md:text-[22px]">
          Add measurement
        </h2>
        <MeasurementForm today={today} />
      </section>

      {entries.length > 0 && (
        <section aria-labelledby="weight-heading" className={`${CARD} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="weight-heading" className="text-xl md:text-[22px]">
              Weight
            </h2>
            <RangeNav current={range.key} />
          </div>
          {series.latest == null ? (
            <p className="text-muted">No entries in this range.</p>
          ) : (
            <dl className="flex flex-wrap gap-x-8 gap-y-2">
              <div>
                <dt className="text-sm text-muted">Latest</dt>
                <dd className="tnum text-2xl font-semibold">{series.latest.toFixed(1)} kg</dd>
              </div>
              {series.change != null && (
                <div>
                  <dt className="text-sm text-muted">Change</dt>
                  <dd className="tnum text-lg">{changeText(series.change, range.key)}</dd>
                </div>
              )}
            </dl>
          )}
          <TrendChart
            title="Weight over time"
            headingLevel={3}
            kind="line"
            format="kg"
            rows={series.rows.map((r) => ({
              label: chartLabel(r.date, spansYears),
              weight: r.weight,
              average: r.average,
            }))}
            series={[
              { key: "weight", label: "Weight", colour: "var(--muted)" },
              { key: "average", label: "7-day average", colour: "var(--primary)" },
            ]}
          />
        </section>
      )}

      {entries.length > 0 && (
        <section aria-labelledby="entries-heading" className={`${CARD} space-y-4`}>
          <h2 id="entries-heading" className="text-xl md:text-[22px]">
            Entries
          </h2>
          <EntriesTable entries={entries} today={today} />
        </section>
      )}

      <section aria-labelledby="details-heading" className={`${CARD} space-y-4`}>
        <h2 id="details-heading" className="text-xl md:text-[22px]">
          Your details
        </h2>
        <DetailsForm heightCm={details.heightCm} sex={details.sex} />
      </section>
    </div>
  );
}
