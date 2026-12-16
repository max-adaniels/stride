import { Inbox } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ViewTransition } from "@/components/view-transition";
import {
  PAGE_SIZE,
  filtersToParams,
  hasActiveFilters,
  parseFilters,
} from "@/lib/activities/filters";
import { getProfileTimezone, listActivities } from "@/lib/activities/list";
import { routePieces } from "@/lib/map/privacy";
import { step } from "@/lib/stagger";
import { loadPrivacyZones } from "@/lib/map/privacy-load";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ActivityRow } from "./activity-row";
import { FiltersForm } from "./filters-form";

export const metadata = { title: "Activities" };

export default async function ActivitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const filters = parseFilters(await searchParams);
  const supabase = await createSupabaseServerClient();
  const timeZone = await getProfileTimezone(supabase);
  const { rows, hasMore, error } = await listActivities(supabase, filters, timeZone);
  // Thumbnails leave out the parts of each route inside the owner's privacy zones.
  const { data: auth } = await supabase.auth.getUser();
  const privacyZones = auth.user ? await loadPrivacyZones(supabase, auth.user.id) : [];
  const filtered = hasActiveFilters(filters);

  const withLimit = (limit: number) => {
    const p = filtersToParams(filters);
    p.set("limit", String(limit));
    return `/activities?${p.toString()}`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl md:text-[28px]">Activities</h1>
        <div className="flex gap-2">
          <Button asChild variant="secondary">
            <Link href="/import">Import</Link>
          </Button>
          <Button asChild>
            <Link href="/activities/new">Add run</Link>
          </Button>
        </div>
      </div>

      <FiltersForm initial={filters} />

      {error ? (
        <section className="card p-6 text-center">
          <p className="font-semibold">We couldn&rsquo;t load your runs.</p>
          <p className="mt-1 text-sm text-muted">Check your connection and try again.</p>
          <Button asChild variant="secondary" className="mt-4">
            <Link href={withLimit(filters.limit)}>Try again</Link>
          </Button>
        </section>
      ) : rows.length === 0 ? (
        <section className="card p-8 text-center">
          <Inbox aria-hidden size={32} strokeWidth={1.75} className="mx-auto text-muted" />
          {filtered ? (
            <>
              <p className="mt-3 font-semibold">No runs match these filters</p>
              <Button asChild variant="secondary" className="mt-4">
                <Link href="/activities">Clear filters</Link>
              </Button>
            </>
          ) : (
            <>
              <p className="mt-3 font-semibold">No runs yet. Import your first one.</p>
              <Button asChild className="mt-4">
                <Link href="/import">Import runs</Link>
              </Button>
            </>
          )}
        </section>
      ) : (
        <>
          {/* New filters crossfade the list; the first twelve rows step in, the rest together.
              A change of page moves the list with the page, not on its own. */}
          <ViewTransition enter="none" exit="none">
            <ul className="stagger space-y-3">
              {rows.map((row, i) => (
                <li key={row.id} style={i < 12 ? step(i) : undefined}>
                  <ActivityRow row={row} pieces={routePieces(row.route_geojson, privacyZones)} />
                </li>
              ))}
            </ul>
          </ViewTransition>
          {hasMore && (
            <div className="text-center">
              <Button asChild variant="secondary">
                <Link href={withLimit(filters.limit + PAGE_SIZE)}>Load more</Link>
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
