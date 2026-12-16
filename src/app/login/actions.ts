"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { originOf } from "@/lib/auth/origin";
import { emailSchema } from "@/lib/auth/schema";
import { clientIp, emailSubject, rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SignInState = {
  status: "idle" | "error" | "unconfirmed";
  message?: string;
  email?: string;
};
export type ResendState = { status: "idle" | "sent" | "error"; message?: string };

// Errors carry the typed email back, so the form can keep it after React resets the fields.
const wrong = (email: string): SignInState => ({
  status: "error",
  message: "Email or password is wrong.",
  email,
});
const failed = (email: string): SignInState => ({
  status: "error",
  message: "Could not sign in. Try again.",
  email,
});

/**
 * Email + password sign-in. An unknown email and a wrong password get the same message, so the
 * form never reveals who has an account.
 */
export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const raw = formData.get("email");
  const typed = typeof raw === "string" ? raw : "";
  if (!(await rateLimit("sign-in", clientIp(await headers()))).ok)
    return { status: "error", message: TOO_MANY, email: typed };

  const email = emailSchema.safeParse(raw);
  const password = formData.get("password");
  if (!email.success || typeof password !== "string" || password === "") return wrong(typed);

  let code: string | undefined;
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });
    if (error) code = error.code ?? "unknown";
  } catch {
    return failed(email.data);
  }
  if (code === "email_not_confirmed") return { status: "unconfirmed", email: email.data };
  if (code === "invalid_credentials") return wrong(email.data);
  if (code) return failed(email.data);
  redirect("/");
}

/** Sends the sign-up confirmation email again. Always says "sent", whether or not the account exists. */
export async function resendConfirmation(
  _prev: ResendState,
  formData: FormData,
): Promise<ResendState> {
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
    await supabase.auth.resend({
      type: "signup",
      email: email.data,
      options: { emailRedirectTo: `${await originOf()}/auth/confirm` },
    });
  } catch {
    // Same answer either way.
  }
  return { status: "sent" };
}
