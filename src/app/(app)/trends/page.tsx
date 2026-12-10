import { redirect } from "next/navigation";
import { getProfileTimezone } from "@/lib/activities/list";
import { zonedToUtcIso } from "@/lib/manual-activity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loadTrendRuns } from "@/lib/trends/load";
import { buildTrends, parseRange } from "@/lib/trends/range";
import { localDate } from "@/lib/trends/weeks";
import { TrendsView } from "./trends-view";
import { loadBodyEntries } from "@/lib/body/load";
import { weeklyMeanWeight } from "@/lib/body/weight";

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
  const trends = buildTrends(runs, range, { today, timeZone });
  const show = (Array.isArray(params.weight) ? params.weight[0] : params.weight) === "1";
  // A cheap count decides whether to offer the overlay; entries load only when it is shown.
  const { count } = await supabase
    .from("body_measurements")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id);
  const available = (count ?? 0) > 0;
  const entries =
    show && available && trends.unit === "week"
      ? await loadBodyEntries(supabase, auth.user.id)
      : [];
  const values = weeklyMeanWeight(
    entries,
    trends.buckets.map((b) => b.start),
  );
  return <TrendsView trends={trends} weight={{ show, available, values }} />;
}
