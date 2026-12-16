"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/activities/detail";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { limitAction } from "@/lib/rate-limit-action";

const NOT_FOUND = "Could not find that run";

/**
 * Deletes one of the signed-in user's runs. The database removes its laps, splits, segments,
 * streams, bests, findings and summary by cascade; the original file is removed from Storage.
 * Redirects to the activities list on success.
 */
export async function deleteActivity(id: string): Promise<{ error: string }> {
  if (!isUuid(id)) return { error: NOT_FOUND };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Not signed in" };
  const userId = auth.user.id;
  const limited = await limitAction("write", userId);
  if (limited) return { error: limited };

  const { data: run } = await supabase
    .from("activities")
    .select("id, source, file_sha256")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!run) return { error: NOT_FOUND };

  const { error } = await supabase.from("activities").delete().eq("id", id).eq("user_id", userId);
  if (error) return { error: "Could not delete the run. Try again." };

  // The run is gone either way; a file left behind is removed later by "Delete everything".
  if (run.file_sha256) {
    const path = `${userId}/${run.file_sha256}.${run.source}`;
    const removed = await createSupabaseAdminClient().storage.from("fit-originals").remove([path]);
    if (removed.error) console.error("Could not remove original file", removed.error.message);
  }

  for (const path of ["/", "/activities", "/trends"]) revalidatePath(path);
  redirect("/activities");
}
