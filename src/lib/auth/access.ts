import { isOwnerEmail } from "./owner";

export type AccessDecision = "allow" | "to-login" | "deny";

// The install files (manifest, service worker, icons) hold nothing personal; the phone fetches
// the manifest without cookies, so they must work signed out. Icons under /icons/*.png never
// reach this check (the middleware skips .png).
const PUBLIC_PATHS = new Set([
  "/login",
  "/auth/callback",
  "/manifest.webmanifest",
  "/sw.js",
  "/icon",
  "/apple-icon",
]);

/** One decision per request: public path, signed-out, signed-in non-owner, or owner. */
export function decideAccess(input: {
  pathname: string;
  email: string | null;
  ownerEmail: string | undefined;
}): AccessDecision {
  const { pathname, email, ownerEmail } = input;
  if (PUBLIC_PATHS.has(pathname)) return "allow";
  if (!email) return "to-login";
  return isOwnerEmail(email, ownerEmail) ? "allow" : "deny";
}
