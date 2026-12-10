import { isOwnerEmail } from "./owner";

export type AccessDecision = "allow" | "to-login" | "deny";

const PUBLIC_PATHS = new Set(["/login", "/auth/callback"]);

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
