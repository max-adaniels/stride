import Link from "next/link";
import { Button } from "@/components/ui/button";
import { countStale } from "@/lib/analysis/recheck";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { localDate } from "@/lib/trends/weeks";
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

  const [stale, totalRuns] = auth.user
    ? await Promise.all([
        countStale(supabase, auth.user.id).catch(() => null),
        countRuns(supabase, auth.user.id),
      ])
    : [0, 0];

  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h1 className="text-2xl md:text-[28px]">Settings</h1>
        <Link href="/body" className="text-sm font-semibold text-primary hover:underline">
          Body and personal details
        </Link>
      </div>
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
      {auth.user && (
        <section aria-labelledby="your-data" className="mt-6 border-t border-border pt-4">
          <h2 id="your-data" className="mb-3 text-lg">
            Your data
          </h2>
          <YourData
            userId={auth.user.id}
            today={localDate(new Date().toISOString(), profile?.timezone ?? "UTC")}
          />
        </section>
      )}
      <form action="/auth/signout" method="post" className="mt-6 border-t border-border pt-4">
        <Button type="submit" variant="secondary">
          Sign out
        </Button>
      </form>
    </section>
  );
}
