"use server";

import { headers } from "next/headers";
import { originOf } from "@/lib/auth/origin";
import { emailSchema, newPasswordSchema } from "@/lib/auth/schema";
import { clientIp, rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Field = "email" | "password" | "confirm";

export type RegisterState = {
  status: "idle" | "sent" | "error";
  email?: string;
  message?: string;
  fieldErrors?: Partial<Record<Field, string>>;
};

/**
 * Creates an account and sends the confirmation email. An address that already has an account
 * gets the same "check your email" result, so the form never reveals who has one.
 */
export async function register(_prev: RegisterState, formData: FormData): Promise<RegisterState> {
  const raw = formData.get("email");
  // Sent back on every error, so the form keeps what was typed after React resets the fields.
  const typed = typeof raw === "string" ? raw : "";
  const email = emailSchema.safeParse(raw);
  const passwords = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  const fieldErrors: Partial<Record<Field, string>> = {};
  if (!email.success) fieldErrors.email = email.error.issues[0].message;
  if (!passwords.success) {
    for (const issue of passwords.error.issues) {
      const key = issue.path[0] as Field;
      fieldErrors[key] ??= issue.message;
    }
  }
  if (!email.success || !passwords.success) return { status: "error", fieldErrors, email: typed };

  if (!(await rateLimit("register", clientIp(await headers()))).ok)
    return { status: "error", message: TOO_MANY, email: typed };

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signUp({
      email: email.data,
      password: passwords.data.password,
      options: { emailRedirectTo: `${await originOf()}/auth/confirm` },
    });
    if (error && error.code !== "user_already_exists" && error.code !== "email_exists") {
      return { status: "error", message: "Could not create the account. Try again.", email: typed };
    }
  } catch {
    return { status: "error", message: "Could not create the account. Try again.", email: typed };
  }
  return { status: "sent", email: email.data };
}
