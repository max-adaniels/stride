import { NextResponse, type NextRequest } from "next/server";
import { isOwnerEmail } from "@/lib/auth/owner";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Magic-link landing: exchange the code for a session, then re-check the owner lock. */
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return to("/login?error=expired");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return to("/login?error=expired");

  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || !isOwnerEmail(user.email, process.env.OWNER_EMAIL)) {
    await supabase.auth.signOut();
    return to("/login?error=not-allowed");
  }

  // First sign-in creates the owner's profile row; later sign-ins leave it untouched.
  await supabase
    .from("profiles")
    .upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true });
  return to("/");
}
