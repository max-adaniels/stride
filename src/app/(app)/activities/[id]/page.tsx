import Link from "next/link";
import { ViewTransition } from "@/components/view-transition";
import { Button } from "@/components/ui/button";
import { getActivityDetail, zonesForProfile } from "@/lib/activities/detail";
import { ENGINE_VERSION } from "@/lib/analysis/config";
import { buildChartPoints, walkingRanges } from "@/lib/charts/series";
import {
  formatCadence,
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatLocalDateTime,
  formatPace,
} from "@/lib/format";
import { loadPrivacyZones } from "@/lib/map/privacy-load";
import { buildRouteMapData } from "@/lib/map/route-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DeleteRunButton } from "./delete-run-button";
import { CoachingPanel } from "./coaching-panel";
import { ComparisonPanel } from "./comparison-panel";
import { HoverProvider } from "./hover-context";
import { LapsTable } from "./laps-table";
import { NotFoundState } from "./not-found-state";
import { PrivacyToggle } from "./privacy-toggle";
import { RouteMap } from "./route-map";
import { RunCharts } from "./run-charts";
import { SegmentsTable } from "./segments-table";
import { SplitsTable } from "./splits-table";
import { SmallStat, StatTile } from "./stat-tile";
import { ZoneBar } from "./zone-bar";

export const metadata = { title: "Activity" };

const metres = (v: number | null) => (v == null ? "–" : `${Math.round(v)} m`);

/** The stored not-assessed list, ignoring anything that is not {area, reason} text. */
function parseNotAssessed(value: unknown): { area: string; reason: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) =>
    v && typeof v.area === "string" && typeof v.reason === "string"
      ? [{ area: v.area, reason: v.reason }]
      : [],
  );
}

export default async function ActivityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ reveal?: string }>;
}) {
  const { id } = await params;
  const revealed = (await searchParams)?.reveal === "1";
  const supabase = await createSupabaseServerClient();
  const detail = await getActivityDetail(supabase, id);
  if (!detail) return <NotFoundState />;

  const { activity: a, findings, laps, segments, splits, profile, stream } = detail;
  const manual = a.source === "manual";
  const zones = zonesForProfile(profile);
  // Thin the series on the server so only about 600 points travel to the browser.
  const chartPoints = stream && !manual ? buildChartPoints(stream) : [];
  // Privacy zones are applied on the server, so hidden parts never reach the page unless revealed.
  const privacyZones = await loadPrivacyZones(supabase, a.user_id);
  const applied = revealed ? [] : privacyZones;
  const hasRoute = stream != null && a.has_gps && !manual;
  const mapData = hasRoute ? buildRouteMapData(stream, zones, undefined, applied) : null;
  const hiddenByZones =
    hasRoute && mapData == null && applied.length > 0 && buildRouteMapData(stream, zones) != null;
  const walking = a.is_run_walk
    ? walkingRanges(
        segments.map((s) => ({
          kind: s.kind,
          startOffsetS: s.start_offset_s,
          durationS: s.duration_s,
        })),
        chartPoints,
      )
    : [];
  const showCharts = !manual && chartPoints.length > 0;
  const zoneSeconds = a.hr_zone_seconds;
  const showZones = zoneSeconds?.length === 5 && zoneSeconds.some((s) => s > 0);
  // Skip the second row entirely when it would be empty, so the grid adds no stray gap.
  const showDetails =
    detail.comparison != null ||
    showCharts ||
    showZones ||
    splits.length > 0 ||
    laps.length > 0 ||
    (a.is_run_walk && segments.length > 0);

  return (
    <HoverProvider>
      <div className="space-y-6 md:space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          {/* The list row or the dashboard's last-run card grows into this block. */}
          <ViewTransition name={`activity-${a.id}`} default="none" share="activity-morph">
            <div className="min-w-0">
              <h1 className="text-2xl md:text-[28px]">{a.name}</h1>
              <p className="tnum mt-1 text-sm text-muted">
                {formatLocalDateTime(a.started_at, a.utc_offset_min, a.timezone)}
                {a.run_type && <span className="capitalize"> · {a.run_type}</span>}
              </p>
            </div>
          </ViewTransition>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <Link href={`/compare?a=${a.id}`}>Compare with another run</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href={`/activities/${a.id}/edit`}>Edit</Link>
            </Button>
            <DeleteRunButton id={a.id} />
          </div>
        </header>

        <section aria-label="Headline stats">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile
              label="Distance"
              value={formatDistanceKm(a.distance_m)}
              count={{ value: a.distance_m, format: "km2" }}
            />
            <StatTile
              label="Moving time"
              value={formatDuration(a.moving_s)}
              count={{ value: a.moving_s, format: "duration" }}
            />
            <StatTile
              label="Average pace"
              value={formatPace(a.avg_pace_s_per_km)}
              count={{ value: a.avg_pace_s_per_km, format: "pace" }}
            />
            <StatTile label="Average heart rate" value={formatHr(a.avg_hr)} />
          </dl>
        </section>

        <section aria-label="More stats" className="card px-4 py-3 md:px-6 md:py-4">
          {/* items-end keeps values on one line per row when a label wraps. */}
          <dl className="grid grid-cols-3 items-end gap-x-4 gap-y-3 md:gap-x-6 lg:grid-cols-5">
            <SmallStat label="Max heart rate" value={formatHr(a.max_hr)} />
            <SmallStat label="Cadence" value={formatCadence(a.avg_cadence_spm)} />
            <SmallStat label="Ascent (approximate)" value={metres(a.ascent_m)} />
            <SmallStat label="Descent (approximate)" value={metres(a.descent_m)} />
            {a.calories != null && <SmallStat label="Calories" value={`${a.calories} kcal`} />}
          </dl>
        </section>

        {/* On phones: map, panel, then the rest. From lg: everything in 8 columns, panel in 4 beside it. */}
        <div className="grid gap-6 md:gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 lg:col-start-1 lg:row-start-1">
            {manual ? (
              <p className="card p-4 text-muted">Manual run: no map or charts</p>
            ) : (
              <>
                <RouteMap
                  data={mapData}
                  distanceLabel={formatDistanceKm(a.distance_m)}
                  hiddenByZones={hiddenByZones}
                />
                {hasRoute && privacyZones.length > 0 && (
                  <PrivacyToggle id={a.id} revealed={revealed} />
                )}
              </>
            )}
          </div>
          <div className="lg:sticky lg:top-4 lg:col-span-4 lg:col-start-9 lg:row-span-2 lg:row-start-1 lg:self-start">
            <CoachingPanel
              activityId={a.id}
              verdict={a.verdict}
              findings={findings}
              notAssessed={parseNotAssessed(a.not_assessed)}
              analysed={a.analysed_at != null}
              stale={a.analysed_at != null && a.engine_version !== ENGINE_VERSION}
            />
          </div>
          {showDetails && (
            <div className="min-w-0 space-y-6 md:space-y-8 lg:col-span-8 lg:col-start-1 lg:row-start-2">
              <ComparisonPanel activityId={a.id} view={detail.comparison} />
              {showCharts && <RunCharts points={chartPoints} walking={walking} zones={zones} />}
              <ZoneBar seconds={a.hr_zone_seconds} zones={zones} />
              <SplitsTable
                splits={splits}
                mapKms={mapData ? Object.keys(mapData.kmBounds).map(Number) : []}
              />
              {a.is_run_walk && <SegmentsTable segments={segments} />}
              <LapsTable laps={laps} />
            </div>
          )}
        </div>
      </div>
    </HoverProvider>
  );
}
