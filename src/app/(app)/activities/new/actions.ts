"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { analyseAfterSave } from "@/lib/analysis/after-save";
import { manualRunSchema, toActivityRow } from "@/lib/manual-activity";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { limitAction } from "@/lib/rate-limit-action";

export type FormState = {
  status: "idle" | "error";
  fieldErrors?: Record<string, string>;
  formError?: string;
  values?: Record<string, string>;
};

const DEFAULT_TZ = "Africa/Johannesburg";

/** Saves a hand-entered run with the signed-in user's own session (row-level security applies). */
export async function saveManualRun(_prev: FormState, formData: FormData): Promise<FormState> {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string") values[k] = v;

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { status: "error", formError: "Not signed in", values };
  const limited = await limitAction("write", auth.user.id);
  if (limited) return { status: "error", formError: limited, values };

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  const timezone = profile?.timezone ?? DEFAULT_TZ;

  const parsed = manualRunSchema(timezone).safeParse(values);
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
    .insert(toActivityRow(parsed.data, timezone, auth.user.id))
    .select("id")
    .single();
  if (error || !data) {
    return {
      status: "error",
      values,
      formError:
        error?.code === "23505"
          ? "You already have a run at that time and duration"
          : "Could not save the run. Try again.",
    };
  }

  // A failed analysis never blocks the save.
  await analyseAfterSave(data.id);

  revalidatePath("/activities");
  redirect(`/activities/${data.id}`);
}
