"use server";

import { headers } from "next/headers";
import { originOf } from "@/lib/auth/origin";
import { emailSchema } from "@/lib/auth/schema";
import { clientIp, emailSubject, rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ForgotState = { status: "idle" | "sent" | "error"; message?: string };

/** Emails a reset link. Always says "sent", whether or not the account exists. */
export async function requestPasswordReset(
  _prev: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const email = emailSchema.safeParse(formData.get("email"));
  if (!email.success) return { status: "sent" };

  const ip = clientIp(await headers());
  const [byIp, byEmail] = await Promise.all([
    rateLimit("email", ip),
    rateLimit("email", emailSubject(email.data)),
  ]);
  if (!byIp.ok || !byEmail.ok) return { status: "error", message: TOO_MANY };

  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.resetPasswordForEmail(email.data, {
      redirectTo: `${await originOf()}/auth/confirm`,
    });
  } catch {
    // Same answer either way.
  }
  return { status: "sent" };
}
