import { getUserId } from "@/lib/auth/require-user";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { analyseAndSave } from "./server";

/** For server actions after a run is saved: analyse it for the signed-in user. Swallows every error. */
export async function analyseAfterSave(activityId: string): Promise<void> {
  try {
    const userId = await getUserId();
    if (userId) await analyseAndSave(createSupabaseAdminClient(), userId, activityId);
  } catch (e) {
    // The run is already saved; it can be checked again later.
    console.error("analyseAfterSave failed:", e instanceof Error ? e.message : "unknown error");
  }
}
