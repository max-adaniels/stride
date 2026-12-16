/**
 * Set only when a password-reset link is opened. /reset-password works only while it is there, so an
 * ordinary signed-in session cannot change the password without the old one.
 */
export const RECOVERY_COOKIE = "stride-recovery";

export const recoveryCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 900,
};
