import type { NextRequest } from "next/server";
import { CSP_HEADER, contentSecurityPolicy, makeNonce } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // A fresh nonce per page: Next.js reads it from the policy on the request and adds it to its
  // own scripts; the root layout passes x-nonce to the theme script.
  const nonce = makeNonce();
  const policy = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV === "development",
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
  request.headers.set("x-nonce", nonce);
  request.headers.set(CSP_HEADER, policy);

  const response = await updateSession(request);
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
