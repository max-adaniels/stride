"use server";

import { headers } from "next/headers";
import { z } from "@/lib/zod";
import { isOwnerEmail } from "@/lib/auth/owner";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SignInState = { status: "idle" | "sent" | "error"; email?: string };

const ERROR: SignInState = { status: "error" };

async function originOf(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"}`;
}

/**
 * Sends a magic link, but only to the owner. Every failure (not the owner, malformed address,
 * Supabase error) returns the same neutral state so the form never reveals who the owner is.
 */
export async function sendSignInLink(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const raw = formData.get("email");
  const parsed = z.email().safeParse(typeof raw === "string" ? raw.trim().toLowerCase() : "");
  if (!parsed.success) return ERROR;
  const email = parsed.data;
  if (!isOwnerEmail(email, process.env.OWNER_EMAIL)) return ERROR;

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${await originOf()}/auth/callback`, shouldCreateUser: true },
    });
    return error ? ERROR : { status: "sent", email };
  } catch {
    return ERROR;
  }
}
