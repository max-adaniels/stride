import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { ENGINE_VERSION } from "./config";
import { analyseAndSave } from "./server";

export type RecheckResult = { processed: number; failed: number; nextAfterId: string | null };

/** Re-checks one batch of the user's runs, in id order, one at a time. A failed run is counted and skipped. */
export async function recheckBatch(
  admin: SupabaseClient<Database>,
  userId: string,
  afterId: string | null,
  limit = 20,
): Promise<RecheckResult> {
  let query = admin
    .from("activities")
    .select("id")
    .eq("user_id", userId)
    .order("id", { ascending: true });
  if (afterId) query = query.gt("id", afterId);
  const { data, error } = await query.limit(limit);
  if (error) throw new Error(error.message);

  const ids = (data ?? []).map((r) => r.id);
  let failed = 0;
  for (const id of ids) {
    const result = await analyseAndSave(admin, userId, id);
    if (!result.ok) failed += 1;
  }
  return {
    processed: ids.length,
    failed,
    nextAfterId: ids.length === limit ? ids[ids.length - 1] : null,
  };
}

/** Counts the user's runs checked with other rules, never checked, or checked before the profile last changed. */
export async function countStale(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<number> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  const conditions = [
    "engine_version.is.null",
    `engine_version.neq.${ENGINE_VERSION}`,
    "analysed_at.is.null",
  ];
  if (profile?.updated_at) conditions.push(`analysed_at.lt."${profile.updated_at}"`);

  const { count, error } = await supabase
    .from("activities")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .or(conditions.join(","));
  if (error) throw new Error(error.message);
  return count ?? 0;
}
