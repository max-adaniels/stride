"use server";

import { revalidatePath } from "next/cache";
import type { ZodError } from "@/lib/zod";
import { getProfileTimezone } from "@/lib/activities/list";
import { RUNNING_SPORTS } from "@/lib/analysis/config";
import { bodyDetailsSchema, DUPLICATE_DATE_MESSAGE, measurementSchema } from "@/lib/body/schema";
import { limitAction } from "@/lib/rate-limit-action";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type BodyState = {
  status: "idle" | "saved" | "error";
  fieldErrors?: Record<string, string>;
  /** A message for the whole form, e.g. when rate-limited. */
  formError?: string;
  /** Changes on every save, so forms can reset after each one. */
  savedAt?: number;
};

/** Postgres unique violation: an entry already exists for this date. */
const UNIQUE_VIOLATION = "23505";

function fieldErrors(error: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !(key in out)) out[key] = issue.message;
  }
  return out;
}

async function signedIn() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, userId: data.user?.id ?? null };
}

/** Adds a measurement, or edits one when the form carries its id. One entry per date. */
export async function saveMeasurement(_prev: BodyState, formData: FormData): Promise<BodyState> {
  const { supabase, userId } = await signedIn();
  if (!userId) return { status: "error" };
  const limited = await limitAction("write", userId);
  if (limited) return { status: "error", formError: limited };
  const timeZone = await getProfileTimezone(supabase);
  const parsed = measurementSchema(timeZone).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };

  const { id, ...values } = parsed.data;
  const { error } = id
    ? await supabase.from("body_measurements").update(values).eq("id", id).eq("user_id", userId)
    : await supabase.from("body_measurements").insert({ user_id: userId, ...values });
  if (error?.code === UNIQUE_VIOLATION) {
    return { status: "error", fieldErrors: { measured_on: DUPLICATE_DATE_MESSAGE } };
  }
  if (error) return { status: "error" };

  revalidatePath("/body");
  return { status: "saved", savedAt: Date.now() };
}

export async function deleteMeasurement(id: string): Promise<{ ok: boolean }> {
  const { supabase, userId } = await signedIn();
  if (!userId) return { ok: false };
  if (await limitAction("write", userId)) return { ok: false };
  const { error } = await supabase
    .from("body_measurements")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return { ok: false };
  revalidatePath("/body");
  return { ok: true };
}

/** Saves height and sex only, so it never touches the fields Settings owns. */
export async function saveBodyDetails(_prev: BodyState, formData: FormData): Promise<BodyState> {
  const parsed = bodyDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const { supabase, userId } = await signedIn();
  if (!userId) return { status: "error" };
  const limited = await limitAction("write", userId);
  if (limited) return { status: "error", formError: limited };
  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, ...parsed.data }, { onConflict: "user_id" });
  if (error) return { status: "error" };
  revalidatePath("/body");
  return { status: "saved", savedAt: Date.now() };
}

/**
 * Uses a logged resting heart rate as the one in Settings. Leaves `hr_source` alone (it describes
 * the maximum heart rate) and returns the run count, so the caller can re-check past runs.
 */
export async function acceptRestingHr(value: number): Promise<{ ok: boolean; totalRuns: number }> {
  if (!Number.isInteger(value) || value < 30 || value > 100) return { ok: false, totalRuns: 0 };
  const { supabase, userId } = await signedIn();
  if (!userId) return { ok: false, totalRuns: 0 };
  if (await limitAction("write", userId)) return { ok: false, totalRuns: 0 };
  const { error } = await supabase
    .from("profiles")
    .update({ resting_hr: value })
    .eq("user_id", userId);
  if (error) return { ok: false, totalRuns: 0 };
  const { count } = await supabase
    .from("activities")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("sport", [...RUNNING_SPORTS]);
  revalidatePath("/body");
  revalidatePath("/settings");
  return { ok: true, totalRuns: count ?? 0 };
}
