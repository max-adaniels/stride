import { rateLimit, tooManyRequests, type Bucket } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type UserCheck =
  | { ok: true; userId: string; supabase: Awaited<ReturnType<typeof createSupabaseServerClient>> }
  | { ok: false; response: Response };

/** For server actions: the signed-in user's id, or null. */
export async function getUserId(): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

/**
 * For route handlers: a valid session, else a 401. With a bucket, the request also counts against
 * that user's rate limit, and a user over it gets a 429.
 */
export async function requireUser(bucket?: Bucket): Promise<UserCheck> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user)
    return { ok: false, response: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (bucket) {
    const limit = await rateLimit(bucket, user.id);
    if (!limit.ok) return { ok: false, response: tooManyRequests(limit.retryAfter) };
  }
  return { ok: true, userId: user.id, supabase };
}
