// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
const resend = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signInWithPassword, resend } }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://stride.test", "x-forwarded-for": "1.2.3.4" }),
}));
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));

import { emailSubject, TOO_MANY } from "@/lib/rate-limit";
import { resendConfirmation, signIn } from "./actions";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const idle = { status: "idle" } as const;
const WRONG = "Email or password is wrong.";

beforeEach(() => {
  signInWithPassword.mockReset().mockResolvedValue({ data: {}, error: null });
  resend.mockReset().mockResolvedValue({ error: null });
  redirect.mockClear();
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("signIn", () => {
  it("signs in with the trimmed, lowercased email and goes to the dashboard", async () => {
    await expect(
      signIn(idle, form({ email: "  A@Example.COM ", password: "correct horse" })),
    ).rejects.toThrow("NEXT_REDIRECT /");
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "a@example.com",
      password: "correct horse",
    });
    expect(rateLimit).toHaveBeenCalledWith("sign-in", "1.2.3.4");
  });

  it("says the same thing for a wrong password and an unknown email", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    expect(await signIn(idle, form({ email: "a@example.com", password: "nope" }))).toEqual({
      status: "error",
      message: WRONG,
      email: "a@example.com",
    });
  });

  it("asks an unconfirmed account to confirm first", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
    expect(await signIn(idle, form({ email: "A@example.com", password: "pw123456" }))).toEqual({
      status: "unconfirmed",
      email: "a@example.com",
    });
  });

  it("gives a general message for any other failure", async () => {
    signInWithPassword.mockRejectedValue(new Error("network"));
    expect(await signIn(idle, form({ email: "a@example.com", password: "pw123456" }))).toEqual({
      status: "error",
      message: "Could not sign in. Try again.",
      email: "a@example.com",
    });
  });

  it("rejects a malformed email or empty password without calling Supabase", async () => {
    for (const values of <Record<string, string>[]>[
      { email: "not-an-email", password: "pw123456" },
      { email: "a@example.com", password: "" },
      {},
    ]) {
      expect(await signIn(idle, form(values))).toMatchObject({ status: "error", message: WRONG });
    }
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("refuses when the IP is over the sign-in limit, without calling Supabase", async () => {
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 });
    expect(await signIn(idle, form({ email: "a@example.com", password: "pw123456" }))).toEqual({
      status: "error",
      message: TOO_MANY,
      email: "a@example.com",
    });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("resendConfirmation", () => {
  it("resends the sign-up email with a link back to /auth/confirm", async () => {
    expect(await resendConfirmation(idle, form({ email: " A@example.com" }))).toEqual({
      status: "sent",
    });
    expect(resend).toHaveBeenCalledWith({
      type: "signup",
      email: "a@example.com",
      options: { emailRedirectTo: "https://stride.test/auth/confirm" },
    });
    expect(rateLimit).toHaveBeenCalledWith("email", "1.2.3.4");
    expect(rateLimit).toHaveBeenCalledWith("email", emailSubject("a@example.com"));
  });

  it("says sent even when Supabase fails, so it reveals nothing", async () => {
    resend.mockResolvedValue({ error: { message: "x" } });
    expect(await resendConfirmation(idle, form({ email: "a@example.com" }))).toEqual({
      status: "sent",
    });
  });

  it("refuses when the address is over the email limit", async () => {
    rateLimit.mockImplementation(async (_b: string, subject: string) =>
      subject === emailSubject("a@example.com") ? { ok: false, retryAfter: 60 } : { ok: true },
    );
    expect(await resendConfirmation(idle, form({ email: "a@example.com" }))).toEqual({
      status: "error",
      message: TOO_MANY,
    });
    expect(resend).not.toHaveBeenCalled();
  });
});
