import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import type { Database } from "./database.types";

/**
 * Refreshes the session cookies, then sends signed-out visitors to /login.
 * Fails closed: without Supabase configuration every visitor counts as signed out.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let response = NextResponse.next({ request });
  let signedIn = false;

  if (url && anonKey) {
    const supabase = createServerClient<Database>(url, anonKey, {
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
    signedIn = data.user !== null;
  }

  const decision = decideAccess({ pathname: request.nextUrl.pathname, signedIn });
  if (decision === "allow") return response;

  const target = decision === "to-home" ? "/" : "/login";
  const redirect = NextResponse.redirect(new URL(target, request.url));
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
