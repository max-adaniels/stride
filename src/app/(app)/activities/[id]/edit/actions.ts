"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/activities/detail";
import { editSchema } from "@/lib/activities/edit";
import { analyseAfterSave } from "@/lib/analysis/after-save";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { FormState } from "../../new/actions";
import { limitAction } from "@/lib/rate-limit-action";

/** Saves name, run type, effort and notes with the signed-in user's own session (row-level security applies). */
export async function saveActivityEdit(
  id: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string") values[k] = v;

  if (!isUuid(id)) return { status: "error", formError: "Could not find that run", values };

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { status: "error", formError: "Not signed in", values };
  const limited = await limitAction("write", auth.user.id);
  if (limited) return { status: "error", formError: limited, values };

  const parsed = editSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (key && !(key in fieldErrors)) fieldErrors[key] = issue.message;
    }
    return { status: "error", fieldErrors, values };
  }

  const { data, error } = await supabase
    .from("activities")
    .update(parsed.data)
    .eq("id", id)
    .select("id");
  if (error) {
    return { status: "error", formError: "Could not save the changes. Try again.", values };
  }
  if (!data || data.length === 0) {
    return { status: "error", formError: "We could not find that run", values };
  }

  // The run type changed the checks that apply, so re-check. A failure here never blocks the save.
  await analyseAfterSave(id);

  revalidatePath("/activities");
  revalidatePath(`/activities/${id}`);
  redirect(`/activities/${id}`);
}
