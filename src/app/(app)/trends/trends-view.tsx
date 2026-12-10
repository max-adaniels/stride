import { AlertTriangle, CheckCircle2, Info, OctagonAlert, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { TrendChart, type TrendRow } from "@/components/trend-chart";
import { Button } from "@/components/ui/button";
import { zoneColors } from "@/lib/tokens";
import { PERIOD } from "@/lib/analysis/config";
import { bucketLabel } from "@/lib/trends/format";
import { RANGES, type Trends } from "@/lib/trends/range";
import type { PeriodFinding } from "@/lib/trends/types";
import { evidenceLabel, formatEvidenceValue } from "../activities/[id]/coaching-panel";

const CARD =
  "rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6";

const KIND: Record<PeriodFinding["kind"], { label: string; colour: string; Icon: LucideIcon }> = {
  problem: { label: "Problem", colour: "text-problem", Icon: OctagonAlert },
  watch: { label: "Watch", colour: "text-watch", Icon: AlertTriangle },
  strength: { label: "Strength", colour: "text-strength", Icon: CheckCircle2 },
  ok: { label: "OK", colour: "text-ok", Icon: Info },
  info: { label: "Info", colour: "text-muted", Icon: Info },
};

const GROUPS: { id: string; heading: string; kinds: PeriodFinding["kind"][] }[] = [
  { id: "trend-change", heading: "What to change", kinds: ["problem", "watch"] },
  { id: "trend-working", heading: "What's working", kinds: ["strength"] },
  { id: "trend-knowing", heading: "Worth knowing", kinds: ["ok", "info"] },
];

function FindingItem({ f }: { f: PeriodFinding }) {
  const { label, colour, Icon } = KIND[f.kind];
  const evidence = Object.entries(f.evidence);
  return (
    <li className="space-y-1.5">
      <p className={`flex items-center gap-1.5 text-sm font-semibold ${colour}`}>
        <Icon aria-hidden size={16} strokeWidth={1.75} />
        {label}
      </p>
      <h4 className="font-semibold">{f.title}</h4>
      <p>{f.explanation}</p>
      {f.suggestion && <p className="text-muted">{f.suggestion}</p>}
      {evidence.length > 0 && (
        <dl className="tnum grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
          {evidence.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{evidenceLabel(k)}</dt>
              <dd>{formatEvidenceValue(k, v)}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

function Coaching({ trends }: { trends: Trends }) {
  const { period } = trends;
  return (
    <section aria-labelledby="coaching-heading" className={`${CARD} space-y-5`}>
      <h2 id="coaching-heading" className="text-xl md:text-[22px]">
        Coaching for this range
      </h2>
      {period.needWeeks != null ? (
        <p className="text-muted">
          Period coaching needs {PERIOD.minWeeks} complete weeks of runs. You have{" "}
          {period.completeWeeks}, so {period.needWeeks} more to go.
        </p>
      ) : (
        <>
          {GROUPS.map((g) => {
            const items = period.findings.filter((f) => g.kinds.includes(f.kind));
            if (items.length === 0) return null;
            return (
              <section key={g.id} aria-labelledby={g.id} className="space-y-3">
                <h3 id={g.id} className="text-base font-bold">
                  {g.heading}
                </h3>
                <ul className="space-y-5">
                  {items.map((f, i) => (
                    <FindingItem key={`${f.code}-${i}`} f={f} />
                  ))}
                </ul>
              </section>
            );
          })}
          {period.notAssessed.length > 0 && (
            <div className="space-y-1 text-sm text-muted">
              <p className="font-semibold">Not assessed</p>
              <ul className="space-y-0.5">
                {period.notAssessed.map((n) => (
                  <li key={n.area}>
                    {n.area.charAt(0).toUpperCase() + n.area.slice(1)}: {n.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export type TrendsWeight = {
  /** The owner asked for the overlay (`?weight=1`). */
  show: boolean;
  /** There is at least one body entry. */
  available: boolean;
  /** Mean weight per bucket, in bucket order; null for weeks without an entry. */
  values: (number | null)[];
};

const NO_WEIGHT: TrendsWeight = { show: false, available: false, values: [] };

function WeightToggle({ trends, weight }: { trends: Trends; weight: TrendsWeight }) {
  const base = `/trends?range=${trends.range.key}`;
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {weight.show && trends.unit !== "week" ? (
        <span className="text-muted">Weight is shown on weekly ranges</span>
      ) : (
        <Link
          href={weight.show ? base : `${base}&weight=1`}
          className="font-semibold text-primary hover:underline"
        >
          {weight.show ? "Hide weight" : "Show weight"}
        </Link>
      )}
      {weight.show && (
        <Link href="/body" className="font-semibold text-primary hover:underline">
          Body
        </Link>
      )}
    </p>
  );
}

/** Weekly or monthly charts and period coaching for the chosen range. */
export function TrendsView({
  trends,
  weight = NO_WEIGHT,
}: {
  trends: Trends;
  weight?: TrendsWeight;
}) {
  const per = trends.unit === "week" ? "week" : "month";
  const overlay = weight.show && weight.available && trends.unit === "week";
  const keep = weight.show ? "&weight=1" : "";
  const rows: TrendRow[] = trends.buckets.map((b) => ({
    label: bucketLabel(b.start, trends.unit),
    partial: b.partial,
    km: b.distanceM / 1000,
    runs: b.runs,
    pace: b.paceSPerKm,
    hr: b.avgHr,
    eff: b.efficiency,
    ...Object.fromEntries(b.zoneSeconds.map((s, i) => [`z${i + 1}`, s / 60])),
  }));
  const distanceRows: TrendRow[] = overlay
    ? rows.map((r, i) => ({ ...r, weight: weight.values[i] ?? null }))
    : rows;
  const zones = [1, 2, 3, 4, 5].map((z) => ({
    key: `z${z}`,
    label: `Zone ${z}`,
    colour: zoneColors[z as 1 | 2 | 3 | 4 | 5],
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl md:text-[28px]">Trends</h1>
        <nav aria-label="Range">
          <ul className="flex flex-wrap gap-1 rounded-lg border border-border bg-surface p-1">
            {RANGES.map((r) => {
              const current = r.key === trends.range.key;
              return (
                <li key={r.key}>
                  <Link
                    href={`/trends?range=${r.key}${keep}`}
                    aria-current={current ? "page" : undefined}
                    className={`block rounded-md px-3 py-1.5 text-sm font-semibold ${
                      current ? "bg-primary text-on-primary" : "text-muted hover:text-ink"
                    }`}
                  >
                    {r.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {trends.buckets.length === 0 ? (
        <section className={`${CARD} text-center`}>
          <p className="font-semibold">No runs yet. Trends start with your first run.</p>
          <Button asChild className="mt-4">
            <Link href="/import">Import runs</Link>
          </Button>
        </section>
      ) : (
        <>
          <Coaching trends={trends} />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <TrendChart
                title={trends.unit === "week" ? "Weekly distance" : "Monthly distance"}
                rows={distanceRows}
                series={[{ key: "km", label: "Distance", colour: "var(--primary)" }]}
                kind="bar"
                format="km"
                overlay={
                  overlay
                    ? { key: "weight", label: "Weight", colour: "var(--muted)", format: "kg" }
                    : undefined
                }
              />
              {weight.available && <WeightToggle trends={trends} weight={weight} />}
            </div>
            <TrendChart
              title={`Runs per ${per}`}
              rows={rows}
              series={[{ key: "runs", label: "Runs", colour: "var(--primary)" }]}
              kind="bar"
              format="count"
            />
            <TrendChart
              title="Average pace"
              rows={rows}
              series={[{ key: "pace", label: "Pace", colour: "var(--primary)" }]}
              kind="line"
              reversed
              format="pace"
            />
            <TrendChart
              title="Average heart rate"
              rows={rows}
              series={[{ key: "hr", label: "Heart rate", colour: "var(--problem)" }]}
              kind="line"
              format="hr"
            />
            <TrendChart
              title="Time in zones"
              rows={rows}
              series={zones}
              kind="stacked"
              format="min"
            />
            <TrendChart
              title="Efficiency"
              rows={rows}
              series={[{ key: "eff", label: "Metres per heartbeat", colour: "var(--strength)" }]}
              kind="line"
              format="eff"
            />
          </div>
          <p className="text-sm text-muted">
            Efficiency is metres covered per heartbeat; higher means more ground for the same
            effort. Run/walk sessions count their running stretches only. Weeks start on Monday, and
            the current {per} is still in progress.
          </p>
        </>
      )}
    </div>
  );
}
