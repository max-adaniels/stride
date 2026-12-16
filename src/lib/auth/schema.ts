import { z } from "@/lib/zod";

/** Trimmed and lowercased first, so " A@Example.com" and "a@example.com" are one account. */
export const emailSchema = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() : v),
  z.email("Enter a valid email address."),
);

export const passwordSchema = z
  .string("Use at least 8 characters.")
  .min(8, "Use at least 8 characters.");

export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string("Passwords don't match.") })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords don't match.",
    path: ["confirm"],
  });
