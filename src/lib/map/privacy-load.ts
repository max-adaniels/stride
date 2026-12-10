import type { SupabaseClient } from "@supabase/supabase-js";
import type { PrivacyZone } from "./privacy";

/** The owner's privacy zones, oldest first. Throws on a read error. */
export async function loadPrivacyZones(db: SupabaseClient, userId: string): Promise<PrivacyZone[]> {
  const { data, error } = await db
    .from("privacy_zones")
    .select("id, label, lat, lng, radius_m")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((z) => ({
    id: z.id,
    label: z.label,
    lat: Number(z.lat),
    lng: Number(z.lng),
    radiusM: Number(z.radius_m),
  }));
}

/** Where the owner's newest run with a position started, as [lat, lng]; null if none or on error. */
export async function loadLatestRunStart(
  db: SupabaseClient,
  userId: string,
): Promise<[number, number] | null> {
  const { data, error } = await db
    .from("activities")
    .select("start_lat, start_lng")
    .eq("user_id", userId)
    .not("start_lat", "is", null)
    .not("start_lng", "is", null)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || data?.start_lat == null || data?.start_lng == null) return null;
  return [Number(data.start_lat), Number(data.start_lng)];
}
