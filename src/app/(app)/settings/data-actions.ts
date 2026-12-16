"use server";

import { redirect } from "next/navigation";
import { DELETE_TABLES } from "@/lib/data/delete-tables";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { limitAction } from "@/lib/rate-limit-action";

const FAILED = "Could not delete everything. Try again.";
const PAGE = 100;

/**
 * Deletes all of the signed-in user's rows and stored files, keeps their sign-in, then signs them
 * out. Uses the admin client (after checking the user) because row-level security gives the owner
 * no delete right on findings or import jobs. Every step can safely run again after a failure.
 */
export async function deleteEverything(confirm: string): Promise<{ error: string }> {
  if (confirm !== "DELETE") return { error: "Type DELETE to confirm." };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Not signed in" };
  const userId = auth.user.id;
  const limited = await limitAction("write", userId);
  if (limited) return { error: limited };
  const admin = createSupabaseAdminClient();

  for (const table of DELETE_TABLES) {
    const { error } = await admin.from(table).delete().eq("user_id", userId);
    if (error) return { error: FAILED };
  }
  // Start again with an empty profile: the account stays, and the app expects its row.
  {
    const { error } = await admin.from("profiles").insert({ user_id: userId });
    if (error) return { error: FAILED };
  }

  // List every file first: removing while paging would shift the offsets and skip files.
  const bucket = admin.storage.from("fit-originals");
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(userId, { limit: PAGE, offset });
    if (error) return { error: FAILED };
    paths.push(...(data ?? []).map((f) => `${userId}/${f.name}`));
    if (!data || data.length < PAGE) break;
  }
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await bucket.remove(paths.slice(i, i + PAGE));
    if (error) return { error: FAILED };
  }

  await supabase.auth.signOut();
  redirect("/login");
}
