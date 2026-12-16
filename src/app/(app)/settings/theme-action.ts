"use server";

import { z } from "@/lib/zod";
import { limitAction } from "@/lib/rate-limit-action";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { THEME_IDS, type ThemeId } from "@/lib/themes";

const themeSchema = z.enum(THEME_IDS);

/** Saves the quick switch's choice on the signed-in user's own profile. */
export async function saveTheme(theme: ThemeId): Promise<{ ok: boolean }> {
  const parsed = themeSchema.safeParse(theme);
  if (!parsed.success) return { ok: false };

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false };
  if (await limitAction("write", data.user.id)) return { ok: false };

  const { error } = await supabase
    .from("profiles")
    .update({ theme: parsed.data })
    .eq("user_id", data.user.id);
  return { ok: !error };
}
