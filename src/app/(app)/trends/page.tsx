import { redirect } from "next/navigation";
import { getProfileTimezone } from "@/lib/activities/list";
import { zonedToUtcIso } from "@/lib/manual-activity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadTrendRuns } from "@/lib/trends/load";
import { buildTrends, parseRange } from "@/lib/trends/range";
import { localDate } from "@/lib/trends/weeks";
import { TrendsView } from "./trends-view";

export const metadata = { title: "Trends" };

export default async function TrendsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const value = Array.isArray(params.range) ? params.range[0] : params.range;
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const timeZone = await getProfileTimezone(supabase);
  const today = localDate(new Date().toISOString(), timeZone);
  const range = parseRange(value, today);
  const runs = await loadTrendRuns(
    supabase,
    auth.user.id,
    range.from ? zonedToUtcIso(range.from, "00:00", timeZone) : null,
  );
  return <TrendsView trends={buildTrends(runs, range, { today, timeZone })} />;
}
