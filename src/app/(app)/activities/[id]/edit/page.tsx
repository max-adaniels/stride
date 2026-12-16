import { isUuid } from "@/lib/activities/detail";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NotFoundState } from "../not-found-state";
import { EditForm } from "./edit-form";

export const metadata = { title: "Edit activity" };

export default async function EditActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return <NotFoundState />;

  const supabase = await createSupabaseServerClient();
  const { data: activity } = await supabase
    .from("activities")
    .select("id, name, run_type, perceived_effort, notes, source")
    .eq("id", id)
    .maybeSingle();
  if (!activity) return <NotFoundState />;

  return (
    <section className="card p-4 md:p-6">
      <h1 className="text-2xl md:text-[28px]">Edit run</h1>
      <p className="mt-1 text-muted">
        {activity.source === "manual"
          ? "Distance and time for manual runs cannot be changed here yet."
          : "Distance, time and heart rate come from the watch file and are not editable."}
      </p>
      <EditForm activity={activity} />
    </section>
  );
}
