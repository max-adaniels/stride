"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/activities/detail";
import { MAX_ZONES, zoneSchema } from "@/lib/map/privacy-schema";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { limitAction } from "@/lib/rate-limit-action";

export type ZoneState = {
  status: "idle" | "saved" | "error";
  fieldErrors?: Record<string, string>;
  formError?: string;
  /** Changes on every save, so the form can clear itself once per save. */
  savedAt?: number;
};

/** Every page that draws a route reads the zones. */
function revalidateRoutes() {
  for (const path of ["/settings", "/activities", "/"]) revalidatePath(path);
}

/** Adds a privacy zone for the signed-in user, up to MAX_ZONES. */
export async function addZone(_prev: ZoneState, formData: FormData): Promise<ZoneState> {
  const parsed = zoneSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (key && !(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return { status: "error", fieldErrors };
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { status: "error", formError: "Not signed in" };
  const limited = await limitAction("write", data.user.id);
  if (limited) return { status: "error", formError: limited };

  const { count, error: countError } = await supabase
    .from("privacy_zones")
    .select("id", { count: "exact", head: true })
    .eq("user_id", data.user.id);
  if (countError) return { status: "error", formError: "Could not save the zone. Try again." };
  if ((count ?? 0) >= MAX_ZONES)
    return { status: "error", formError: "You can have up to 10 privacy zones." };

  const { error } = await supabase
    .from("privacy_zones")
    .insert({ user_id: data.user.id, ...parsed.data });
  if (error) return { status: "error", formError: "Could not save the zone. Try again." };

  revalidateRoutes();
  return { status: "saved", savedAt: Date.now() };
}

/** Deletes one of the signed-in user's privacy zones. */
export async function deleteZone(id: string): Promise<{ error?: string }> {
  if (!isUuid(id)) return { error: "Could not delete the zone. Try again." };
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "Not signed in" };
  const limited = await limitAction("write", data.user.id);
  if (limited) return { error: limited };

  const { error } = await supabase
    .from("privacy_zones")
    .delete()
    .eq("id", id)
    .eq("user_id", data.user.id);
  if (error) return { error: "Could not delete the zone. Try again." };

  revalidateRoutes();
  return {};
}
