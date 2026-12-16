import { Footprints } from "lucide-react";
import Link from "next/link";
import { ViewTransition } from "@/components/view-transition";
import { CountUp, type CountFormat } from "@/components/count-up";
import { StreakFlame } from "@/components/streak-flame";
import { TrendChart } from "@/components/trend-chart";
import { Button } from "@/components/ui/button";
import { VerdictBadge } from "@/components/verdict-badge";
import { BEST_NAME, formatBest } from "@/lib/comparison/view";
import { formatDistanceKm, formatDuration, formatPace } from "@/lib/format";
import type { DashboardNumbers } from "@/lib/trends/dashboard";
import { bucketLabel, dayLabel, km } from "@/lib/trends/format";
import type { CurrentBest, LastRun } from "@/lib/trends/load";
import { step } from "@/lib/stagger";
import { flameSize } from "@/lib/trends/streak";
import { RouteThumb } from "../activities/route-thumb";

export type DashboardData = {
  timeZone: string;
  numbers: DashboardNumbers;
  lastRun: LastRun | null;
  /** The last run's route outside the owner's privacy zones. */
  lastRunPieces: [number, number][][];
  bests: CurrentBest[];
};

const CARD = "card p-4 md:p-6";
const FINDING_LABEL = {
  problem: "Problem",
  watch: "Watch",
  strength: "Strength",
  ok: "OK",
  info: "Info",
} as const;
const FINDING_COLOUR = {
  problem: "text-problem",
  watch: "text-watch",
  strength: "text-strength",
  ok: "text-ok",
  info: "text-muted",
} as const;

/** A week number that counts up from zero when the dashboard opens. */
function Stat({
  label,
  value,
  format,
  last,
}: {
  label: string;
  value: number;
  format: CountFormat;
  last: string;
}) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-display text-2xl md:text-[28px]">
        <CountUp value={value} format={format} className="display-size" />
      </dd>
      <dd className="tnum text-sm text-muted">
        Last week <span className="whitespace-nowrap">{last}</span>
      </dd>
    </div>
  );
}

function restText(days: number | null): string {
  if (days == null) return "No runs yet";
  if (days === 0) return "You ran today";
  if (days === 1) return "Last run yesterday";
  return `${days} days since your last run`;
}

function runsThisWeekText(n: number): string {
  if (n === 0) return "No runs yet this week";
  return `${n} ${n === 1 ? "run" : "runs"} this week`;
}

/** Home page: this week at a glance, the last run, streak and rest, and personal bests. */
export function DashboardView({ data }: { data: DashboardData }) {
  const { numbers, lastRun, bests, timeZone } = data;
  if (!lastRun) {
    return (
      <section className={`${CARD} enter text-center`}>
        <Footprints aria-hidden size={32} strokeWidth={1.75} className="mx-auto text-primary" />
        <h1 className="mt-3 text-2xl md:text-[28px]">Welcome to Stride</h1>
        <p className="mx-auto mt-2 max-w-prose text-muted">
          Import runs from your watch or Garmin Connect to see your week, your progress and coaching
          on every run.
        </p>
        <Button asChild className="mt-5">
          <Link href="/import">Import runs</Link>
        </Button>
      </section>
    );
  }

  const { thisWeek, lastWeek } = numbers;
  const bars = numbers.weeks.map((w) => ({
    label: bucketLabel(w.start, "week"),
    partial: w.partial,
    km: w.distanceM / 1000,
  }));

  return (
    <div className="stagger space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3" style={step(0)}>
        <h1 className="text-2xl md:text-[28px]">Dashboard</h1>
        <Button asChild variant="secondary">
          <Link href="/import">Import runs</Link>
        </Button>
      </div>

      <section
        aria-labelledby="week-heading"
        className={`${CARD} grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]`}
        style={step(1)}
      >
        <div className="space-y-4">
          <h2 id="week-heading" className="text-xl md:text-[22px]">
            This week
          </h2>
          <dl className="grid grid-cols-3 gap-4">
            <Stat
              label="Distance"
              value={thisWeek.distanceM}
              format="km1"
              last={km(lastWeek.distanceM)}
            />
            <Stat
              label="Time"
              value={thisWeek.movingS}
              format="duration"
              last={formatDuration(lastWeek.movingS)}
            />
            <Stat label="Runs" value={thisWeek.runs} format="int" last={String(lastWeek.runs)} />
          </dl>
        </div>
        <div className="space-y-2">
          <TrendChart
            title="Distance, last 8 weeks"
            headingLevel={3}
            rows={bars}
            series={[{ key: "km", label: "Distance", colour: "var(--primary)" }]}
            kind="bar"
            format="km"
            highlightLast
            height={160}
          />
          <Link href="/trends" className="text-sm underline underline-offset-2">
            See all trends
          </Link>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" style={step(2)}>
        <ViewTransition name={`activity-${lastRun.id}`} default="none" share="activity-morph">
          <section aria-labelledby="last-heading" className={`${CARD} space-y-3`}>
            <h2 id="last-heading" className="text-xl md:text-[22px]">
              Last run
            </h2>
            <div className="flex gap-4">
              <RouteThumb pieces={data.lastRunPieces} />
              <div className="min-w-0 space-y-1">
                <Link
                  href={`/activities/${lastRun.id}`}
                  className="block truncate font-semibold underline-offset-2 hover:underline"
                >
                  {lastRun.name}
                </Link>
                <p className="text-sm text-muted">{dayLabel(lastRun.startedAt, timeZone)}</p>
                <dl className="tnum flex flex-wrap gap-x-4 text-sm">
                  <div className="flex gap-1">
                    <dt className="sr-only">Distance</dt>
                    <dd>{formatDistanceKm(lastRun.distanceM)}</dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="sr-only">Time</dt>
                    <dd>{formatDuration(lastRun.movingS)}</dd>
                  </div>
                  <div className="flex gap-1">
                    <dt className="sr-only">Pace</dt>
                    <dd>{formatPace(lastRun.paceSPerKm)}</dd>
                  </div>
                </dl>
              </div>
            </div>
            {lastRun.verdict && <VerdictBadge verdict={lastRun.verdict} />}
            {lastRun.topFinding && (
              <p className="font-semibold">
                <span className={FINDING_COLOUR[lastRun.topFinding.kind]}>
                  {FINDING_LABEL[lastRun.topFinding.kind]}:
                </span>{" "}
                {lastRun.topFinding.title}
              </p>
            )}
          </section>
        </ViewTransition>

        <section aria-labelledby="streak-heading" className={`${CARD} space-y-2`}>
          <h2 id="streak-heading" className="text-xl md:text-[22px]">
            Streak and rest
          </h2>
          <div className="flex items-end gap-3">
            <StreakFlame size={flameSize(numbers.streak.runsThisWeek)} />
            <div>
              <p className="text-lg font-semibold">
                {numbers.streak.weeks > 0
                  ? `${numbers.streak.weeks} ${numbers.streak.weeks === 1 ? "week" : "weeks"} in a row`
                  : "No current streak"}
              </p>
              <p>{runsThisWeekText(numbers.streak.runsThisWeek)}</p>
            </div>
          </div>
          <p className="text-muted">{restText(numbers.restDays)}</p>
        </section>
      </div>

      {bests.length > 0 && (
        <section aria-labelledby="bests-heading" className={`${CARD} space-y-3`} style={step(3)}>
          <h2 id="bests-heading" className="text-xl md:text-[22px]">
            Personal bests
          </h2>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {bests.map((b) => (
              <li key={b.label}>
                <Link href={`/activities/${b.activityId}`} className="group block">
                  <span className="block text-sm text-muted group-hover:underline">
                    {BEST_NAME[b.label].replace(/^./, (c) => c.toUpperCase())}
                  </span>
                  <span className="tnum block text-lg font-semibold">
                    {formatBest(b.label, b.value)}
                  </span>
                  <span className="block text-sm text-muted">
                    {dayLabel(b.achievedAt, timeZone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
