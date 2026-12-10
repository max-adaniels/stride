"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const hintsSchema = z
  .object({
    maxHr: z.number().int().min(120).max(230).nullable(),
    restingHr: z.number().int().min(30).max(100).nullable(),
    weightKg: z.number().nullable(),
    heightCm: z.number().min(100).max(250).nullable(),
    sex: z.enum(["female", "male", "other"]).nullable(),
  })
  .refine((h) => h.maxHr == null || h.restingHr == null || h.restingHr < h.maxHr, {
    message: "Resting heart rate must be below maximum heart rate",
  });

export type ApplyResult = { ok: true } | { ok: false; error: string };

/**
 * Saves the values the watch reported, after the owner pressed "Use these". Weight is never saved
 * here (the body log comes later). Only values present in the file are written.
 */
export async function applyWatchProfile(input: unknown): Promise<ApplyResult> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Not signed in" };

  const parsed = hintsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those watch values are not valid" };
  const h = parsed.data;

  const row: Record<string, unknown> = { user_id: data.user.id };
  if (h.maxHr != null) row.max_hr = h.maxHr;
  if (h.restingHr != null) row.resting_hr = h.restingHr;
  if (h.heightCm != null) row.height_cm = h.heightCm;
  if (h.sex != null) row.sex = h.sex;
  if (h.maxHr != null || h.restingHr != null) row.hr_source = "watch";

  const { error } = await supabase.from("profiles").upsert(row as never, { onConflict: "user_id" });
  if (error) return { ok: false, error: "Could not save your settings" };

  revalidatePath("/settings");
  return { ok: true };
}
