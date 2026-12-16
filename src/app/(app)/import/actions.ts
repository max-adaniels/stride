"use server";

import { revalidatePath } from "next/cache";
import { z } from "@/lib/zod";
import { getProfileTimezone } from "@/lib/activities/list";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { localDate } from "@/lib/trends/weeks";
import { limitAction } from "@/lib/rate-limit-action";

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

export type WeightOutcome = "added" | "exists" | "out_of_range" | "none";
export type ApplyResult = { ok: true; weight: WeightOutcome } | { ok: false; error: string };

/** Postgres unique violation: a body entry already exists for that date. */
const UNIQUE_VIOLATION = "23505";

/**
 * Saves the values the watch reported, after the owner pressed "Use these". Only values present in
 * the file are written. The weight becomes today's body entry (owner's time zone) unless one is
 * already logged today; it never overwrites one, and a weight outside 30–300 kg is skipped.
 */
export async function applyWatchProfile(input: unknown): Promise<ApplyResult> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Not signed in" };
  const limited = await limitAction("import", data.user.id);
  if (limited) return { ok: false, error: limited };

  const parsed = hintsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those watch values are not valid" };
  const h = parsed.data;
  const userId = data.user.id;

  const row: Record<string, unknown> = {};
  if (h.maxHr != null) row.max_hr = h.maxHr;
  if (h.restingHr != null) row.resting_hr = h.restingHr;
  if (h.heightCm != null) row.height_cm = h.heightCm;
  if (h.sex != null) row.sex = h.sex;
  if (h.maxHr != null || h.restingHr != null) row.hr_source = "watch";
  if (Object.keys(row).length > 0) {
    const { error } = await supabase
      .from("profiles")
      .upsert({ user_id: userId, ...row } as never, { onConflict: "user_id" });
    if (error) return { ok: false, error: "Could not save your settings" };
    revalidatePath("/settings");
  }

  let weight: WeightOutcome = "none";
  if (h.weightKg != null) {
    if (h.weightKg < 30 || h.weightKg > 300) weight = "out_of_range";
    else {
      const timeZone = await getProfileTimezone(supabase);
      const { error } = await supabase.from("body_measurements").insert({
        user_id: userId,
        measured_on: localDate(new Date().toISOString(), timeZone),
        weight_kg: Math.round(h.weightKg * 10) / 10,
      });
      if (error?.code === UNIQUE_VIOLATION) weight = "exists";
      else if (error) return { ok: false, error: "Could not save your weight" };
      else {
        weight = "added";
        revalidatePath("/body");
      }
    }
  }
  return { ok: true, weight };
}
