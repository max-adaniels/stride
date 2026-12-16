export type AccessDecision = "allow" | "to-login" | "to-home";

// The install files (manifest, service worker, icons) hold nothing personal; the phone fetches
// the manifest without cookies, so they must work signed out. Icons under /icons/*.png never
// reach this check (the middleware skips .png). /auth/confirm is where email links land, and
// /forgot-password stays open to signed-in users (an expired reset link sends them there).
const PUBLIC_PATHS = new Set([
  "/auth/confirm",
  "/forgot-password",
  "/manifest.webmanifest",
  "/sw.js",
  "/icon",
  "/apple-icon",
]);

// Pages for signed-out visitors only: a signed-in user is sent to the dashboard.
const AUTH_PAGES = new Set(["/login", "/register"]);

/** One decision per request: public path, sign-in pages, or the app (signed in only). */
export function decideAccess(input: { pathname: string; signedIn: boolean }): AccessDecision {
  const { pathname, signedIn } = input;
  if (PUBLIC_PATHS.has(pathname)) return "allow";
  if (AUTH_PAGES.has(pathname)) return signedIn ? "to-home" : "allow";
  return signedIn ? "allow" : "to-login";
}
