import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NewRunForm } from "./new-run-form";

export const metadata = { title: "Add run" };

export default async function Page() {
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = auth.user
    ? await supabase.from("profiles").select("timezone").eq("user_id", auth.user.id).maybeSingle()
    : { data: null };
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: profile?.timezone ?? "Africa/Johannesburg",
  }).format(new Date());

  return (
    <section className="rounded-xl border border-border bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:p-6">
      <h1 className="text-2xl md:text-[28px]">Add a run</h1>
      <p className="mt-1 text-muted">
        For a run the watch did not record. Imported runs have maps and charts; this one will not.
      </p>
      <NewRunForm today={today} />
    </section>
  );
}
