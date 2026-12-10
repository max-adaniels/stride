import { redirect } from "next/navigation";
import { getProfileTimezone } from "@/lib/activities/list";
import { loadBodyDetails, loadBodyEntries } from "@/lib/body/load";
import { restingHrSuggestion } from "@/lib/body/weight";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/trends/range";
import { localDate } from "@/lib/trends/weeks";
import { BodyView } from "./body-view";

export const metadata = { title: "Body" };

export default async function BodyPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const value = Array.isArray(params.range) ? params.range[0] : params.range;
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");
  const userId = auth.user.id;
  const timeZone = await getProfileTimezone(supabase);
  const today = localDate(new Date().toISOString(), timeZone);
  const [entries, details] = await Promise.all([
    loadBodyEntries(supabase, userId),
    loadBodyDetails(supabase, userId),
  ]);
  return (
    <BodyView
      data={{
        timeZone,
        today,
        userId,
        range: parseRange(value, today),
        details,
        entries,
        suggestion: restingHrSuggestion(entries, details.restingHr),
      }}
    />
  );
}
