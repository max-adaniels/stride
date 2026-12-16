import { NextResponse, type NextRequest } from "next/server";
import { RECOVERY_COOKIE, recoveryCookieOptions } from "@/lib/auth/recovery-cookie";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Where links in auth emails land: sign-up confirmation (type=email) and password reset
 * (type=recovery). Verifying the token hash works in any browser, unlike a PKCE code exchange.
 * The destination is fixed per type, so there is nothing to redirect elsewhere.
 */
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (!tokenHash || (type !== "email" && type !== "recovery")) return to("/login?error=expired");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return to("/login?error=expired");

  if (type === "email") return to("/");
  const res = to("/reset-password");
  res.cookies.set(RECOVERY_COOKIE, "1", recoveryCookieOptions);
  return res;
}
