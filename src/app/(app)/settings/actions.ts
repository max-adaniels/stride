"use server";

import { revalidatePath } from "next/cache";
import { profileInputSchema } from "@/lib/profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { limitAction } from "@/lib/rate-limit-action";

export type SaveState = {
  status: "idle" | "saved" | "error";
  fieldErrors?: Record<string, string>;
  /** A message for the whole form, e.g. when rate-limited. */
  formError?: string;
  /** True after a save that changed heart-rate settings, so past runs need re-checking. */
  recheck?: boolean;
  /** Changes on every save, so each qualifying save can start its own re-check. */
  savedAt?: number;
};

/** Saves the signed-in user's own profile row (created here if sign-in did not manage to). */
export async function saveProfile(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const parsed = profileInputSchema.safeParse(Object.fromEntries(formData));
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
  if (!data.user) return { status: "error" };
  const limited = await limitAction("write", data.user.id);
  if (limited) return { status: "error", formError: limited };

  const p = parsed.data;
  // Zone bounds are not part of this form. Birth year counts because max heart rate can be derived from it.
  const { data: before, error: readError } = await supabase
    .from("profiles")
    .select("max_hr, resting_hr, hr_zone_method, birth_year")
    .eq("user_id", data.user.id)
    .maybeSingle();
  // If the stored profile could not be read, the change is unknown: do not ask for a re-check.
  const recheck =
    !readError &&
    ((before?.max_hr ?? null) !== p.max_hr ||
      (before?.birth_year ?? null) !== p.birth_year ||
      (before?.resting_hr ?? null) !== p.resting_hr ||
      (before?.hr_zone_method ?? "watch") !== p.hr_zone_method);

  const { error } = await supabase.from("profiles").upsert(
    {
      user_id: data.user.id,
      display_name: p.display_name,
      birth_year: p.birth_year,
      max_hr: p.max_hr,
      resting_hr: p.resting_hr,
      units: p.units,
      timezone: p.timezone,
      hr_zone_method: p.hr_zone_method,
      theme: p.theme,
      hr_source: p.max_hr != null ? "manual" : "estimated",
    },
    { onConflict: "user_id" },
  );
  if (error) return { status: "error" };

  revalidatePath("/settings");
  return { status: "saved", recheck, savedAt: Date.now() };
}
