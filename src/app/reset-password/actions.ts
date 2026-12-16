"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery-cookie";
import { newPasswordSchema } from "@/lib/auth/schema";
import { rateLimit, TOO_MANY } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ResetState = {
  status: "idle" | "error";
  message?: string;
  fieldErrors?: { password?: string; confirm?: string };
};

/** Sets a new password, only in the session a reset link opened (see RECOVERY_COOKIE). */
export async function updatePassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const jar = await cookies();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!jar.get(RECOVERY_COOKIE) || !data.user) redirect("/forgot-password");

  const parsed = newPasswordSchema.safeParse({
    password: formData.get("password"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) {
    const fieldErrors: ResetState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as "password" | "confirm";
      fieldErrors[key] ??= issue.message;
    }
    return { status: "error", fieldErrors };
  }

  if (!(await rateLimit("write", data.user.id)).ok) return { status: "error", message: TOO_MANY };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { status: "error", message: "Could not save the password. Try again." };
  jar.delete(RECOVERY_COOKIE);
  redirect("/");
}
