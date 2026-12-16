import "server-only";
import { createHash } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type Bucket = "sign-in" | "register" | "email" | "import" | "analyse" | "write";

/** Requests allowed per fixed window. The one place to tune limits. */
export const LIMITS: Record<Bucket, { limit: number; windowSeconds: number }> = {
  "sign-in": { limit: 10, windowSeconds: 300 },
  register: { limit: 5, windowSeconds: 3600 },
  email: { limit: 3, windowSeconds: 3600 },
  // Each imported file makes 2 calls (upload URL + import); a full Garmin export can be ~1000 files.
  import: { limit: 3000, windowSeconds: 3600 },
  // "Check all runs again" makes one call per 20 runs.
  analyse: { limit: 300, windowSeconds: 3600 },
  write: { limit: 120, windowSeconds: 60 },
};

export const TOO_MANY = "Too many attempts. Try again in a few minutes.";

export type RateLimitResult = { ok: true } | { ok: false; retryAfter: number };

/**
 * Counts one request for `subject` (a user id, IP or email) in `bucket`. Fails open: if the
 * counter cannot be reached the request is allowed, so a counter fault never locks people out.
 */
export async function rateLimit(bucket: Bucket, subject: string): Promise<RateLimitResult> {
  const { limit, windowSeconds } = LIMITS[bucket];
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("hit_rate_limit", {
      p_key: `${bucket}:${subject}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) throw new Error(error.message);
    if (data !== false) return { ok: true };
    // Windows are aligned to the epoch, the same way hit_rate_limit() aligns them.
    const now = Math.floor(Date.now() / 1000);
    return { ok: false, retryAfter: windowSeconds - (now % windowSeconds) };
  } catch (e) {
    console.error("rateLimit failed open:", e instanceof Error ? e.message : "unknown error");
    return { ok: true };
  }
}

/** The visitor's IP as Vercel reports it. */
export function clientIp(h: Headers): string {
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

/** Counts an email address without storing it: the counter table keeps only this hash. */
export function emailSubject(email: string): string {
  return createHash("sha256").update(email).digest("hex");
}

export function tooManyRequests(retryAfter: number): Response {
  return Response.json(
    { error: "Too many requests" },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}
