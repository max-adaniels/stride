import { getOwnerUserId } from "@/lib/auth/require-owner";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { analyseAndSave } from "./server";

/** For server actions after a run is saved: analyse it if the user is the owner. Swallows every error. */
export async function analyseAfterSave(activityId: string): Promise<void> {
  try {
    const ownerId = await getOwnerUserId();
    if (ownerId) await analyseAndSave(createSupabaseAdminClient(), ownerId, activityId);
  } catch (e) {
    // The run is already saved; it can be checked again later.
    console.error("analyseAfterSave failed:", e instanceof Error ? e.message : "unknown error");
  }
}
