import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import type { Database } from "./database.types";

/**
 * Refreshes the session cookies, then applies the owner lock.
 * Fails closed: without Supabase configuration every visitor counts as signed out.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  let email: string | null = null;
  let supabase: ReturnType<typeof createServerClient<Database>> | null = null;

  if (url && anonKey) {
    supabase = createServerClient<Database>(url, anonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // getUser() validates the token with Supabase; getSession() would trust the cookie.
    const { data } = await supabase.auth.getUser();
    email = data.user?.email ?? null;
  }

  const decision = decideAccess({
    pathname: request.nextUrl.pathname,
    email,
    ownerEmail: process.env.OWNER_EMAIL,
  });
  if (decision === "allow") return response;

  if (decision === "deny") await supabase?.auth.signOut();
  const target = decision === "deny" ? "/login?error=not-allowed" : "/login";
  const redirect = NextResponse.redirect(new URL(target, request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
