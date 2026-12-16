import Link from "next/link";
import { Button } from "@/components/ui/button";
import { countStale } from "@/lib/analysis/recheck";
import { loadLatestRunStart, loadPrivacyZones } from "@/lib/map/privacy-load";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { localDate } from "@/lib/trends/weeks";
import { step } from "@/lib/stagger";
import { PrivacyZones } from "./privacy-zones";
import { SettingsForm } from "./settings-form";
import { YourData } from "./your-data";

export const metadata = { title: "Settings" };

async function countRuns(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  userId: string,
): Promise<number> {
  const { count } = await supabase
    .from("activities")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);
  return count ?? 0;
}

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = auth.user
    ? await supabase.from("profiles").select("*").eq("user_id", auth.user.id).maybeSingle()
    : { data: null };

  const [stale, totalRuns, privacyZones, latestStart] = auth.user
    ? await Promise.all([
        countStale(supabase, auth.user.id).catch(() => null),
        countRuns(supabase, auth.user.id),
        loadPrivacyZones(supabase, auth.user.id),
        loadLatestRunStart(supabase, auth.user.id),
      ])
    : [0, 0, [], null];
  // The zone map opens on the first zone, else where the newest run started, else the world.
  const zoneCenter: [number, number] | null = privacyZones[0]
    ? [privacyZones[0].lat, privacyZones[0].lng]
    : latestStart;

  return (
    <section className="card stagger p-4 md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3" style={step(0)}>
        <h1 className="text-2xl md:text-[28px]">Settings</h1>
        <Link href="/body" className="text-sm font-semibold text-primary hover:underline">
          Body and personal details
        </Link>
      </div>
      <div style={step(1)}>
        <SettingsForm profile={profile} totalRuns={totalRuns}>
          <h2 className="text-lg">Run checks</h2>
          <p className="mt-1 text-sm text-muted">
            {stale === null
              ? "Could not check run status"
              : stale === 0
                ? "All runs are up to date"
                : `${stale} ${stale === 1 ? "run was" : "runs were"} checked with older rules or settings`}
          </p>
        </SettingsForm>
      </div>
      {auth.user && (
        <section
          aria-labelledby="privacy-zones"
          className="mt-6 border-t border-border pt-4"
          style={step(2)}
        >
          <h2 id="privacy-zones" className="mb-1 text-lg">
            Privacy zones
          </h2>
          <PrivacyZones zones={privacyZones} center={zoneCenter} />
        </section>
      )}
      {auth.user && (
        <section
          aria-labelledby="your-data"
          className="mt-6 border-t border-border pt-4"
          style={step(3)}
        >
          <h2 id="your-data" className="mb-3 text-lg">
            Your data
          </h2>
          <YourData
            userId={auth.user.id}
            today={localDate(new Date().toISOString(), profile?.timezone ?? "UTC")}
          />
        </section>
      )}
      <form
        action="/auth/signout"
        method="post"
        className="mt-6 border-t border-border pt-4"
        style={step(4)}
      >
        <Button type="submit" variant="secondary">
          Sign out
        </Button>
      </form>
    </section>
  );
}
