import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isOwnerEmail } from "./owner";

export type OwnerCheck =
  | { ok: true; userId: string; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> }
  | { ok: false; response: Response };

/** For server actions: the session user's id if their email equals OWNER_EMAIL, else null. */
export async function getOwnerUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || !isOwnerEmail(user.email, process.env.OWNER_EMAIL)) return null;
  return user.id;
}

/** For route handlers: a valid session whose email equals OWNER_EMAIL, else a 401 or 403 response. */
export async function requireOwner(): Promise<OwnerCheck> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user)
    return { ok: false, response: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (!isOwnerEmail(user.email, process.env.OWNER_EMAIL)) {
    return { ok: false, response: Response.json({ error: "Not allowed" }, { status: 403 }) };
  }
  return { ok: true, userId: user.id, supabase };
}
