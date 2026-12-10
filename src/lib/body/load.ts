import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { allRows } from "@/lib/trends/load";
import type { BodyDetails, BodyEntry, Sex } from "./types";

type Db = SupabaseClient<Database>;

type EntryRow = {
  id: string;
  measured_on: string;
  weight_kg: number | string;
  body_fat_pct: number | string | null;
  resting_hr: number | null;
  note: string | null;
};

const num = (v: number | string | null): number | null => (v == null ? null : Number(v));

/** All of this user's body entries, newest first; reads every page. */
export async function loadBodyEntries(db: Db, userId: string): Promise<BodyEntry[]> {
  const rows = await allRows<EntryRow>(
    (from, to) =>
      db
        .from("body_measurements")
        .select("id, measured_on, weight_kg, body_fat_pct, resting_hr, note")
        .eq("user_id", userId)
        .order("measured_on", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to) as never,
  );
  return rows.map((r) => ({
    id: r.id,
    measuredOn: r.measured_on,
    weightKg: Number(r.weight_kg),
    bodyFatPct: num(r.body_fat_pct),
    restingHr: r.resting_hr,
    note: r.note,
  }));
}

/** Height and sex from the profile, plus the resting heart rate in Settings. */
export async function loadBodyDetails(db: Db, userId: string): Promise<BodyDetails> {
  const { data, error } = await db
    .from("profiles")
    .select("height_cm, sex, resting_hr")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as {
    height_cm: number | string | null;
    sex: Sex | null;
    resting_hr: number | null;
  } | null;
  return {
    heightCm: num(row?.height_cm ?? null),
    sex: row?.sex ?? null,
    restingHr: row?.resting_hr ?? null,
  };
}
