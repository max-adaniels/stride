import { redirect } from "next/navigation";
import { getProfileTimezone } from "@/lib/activities/list";
import { zonedToUtcIso } from "@/lib/manual-activity";
import { routePieces } from "@/lib/map/privacy";
import { loadPrivacyZones } from "@/lib/map/privacy-load";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildDashboard, dashboardFrom } from "@/lib/trends/dashboard";
import { loadCurrentBests, loadLastRun, loadRunDates, loadTrendRuns } from "@/lib/trends/load";
import { localDate } from "@/lib/trends/weeks";
import { DashboardView } from "./dashboard-view";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const userId = auth.user.id;
  const timeZone = await getProfileTimezone(supabase);
  const today = localDate(new Date().toISOString(), timeZone);
  // Full runs only for the Dashboard's 8 weeks; the streak reads just the start times of all runs.
  const [runs, lastRun, bests, runDates, privacyZones] = await Promise.all([
    loadTrendRuns(supabase, userId, zonedToUtcIso(dashboardFrom(today), "00:00", timeZone)),
    loadLastRun(supabase, userId),
    loadCurrentBests(supabase, userId),
    loadRunDates(supabase, userId, timeZone),
    loadPrivacyZones(supabase, userId),
  ]);
  return (
    <DashboardView
      data={{
        timeZone,
        numbers: buildDashboard(runs, { today, timeZone, lastRunAt: lastRun?.startedAt, runDates }),
        lastRun,
        lastRunPieces: lastRun ? routePieces(lastRun.route, privacyZones) : [],
        bests,
      }}
    />
  );
}
