import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOtp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signInWithOtp } }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://stride.test" }),
}));

import { sendSignInLink } from "./actions";

const form = (email?: string) => {
  const f = new FormData();
  if (email !== undefined) f.set("email", email);
  return f;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  signInWithOtp.mockReset();
  signInWithOtp.mockResolvedValue({ error: null });
});

describe("sendSignInLink", () => {
  it("sends a magic link to the owner", async () => {
    const result = await sendSignInLink(idle, form("owner@example.com"));
    expect(result).toEqual({ status: "sent", email: "owner@example.com" });
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "owner@example.com",
      options: { emailRedirectTo: "https://stride.test/auth/callback", shouldCreateUser: true },
    });
  });

  it("accepts the owner's address in a different case with stray spaces", async () => {
    const result = await sendSignInLink(idle, form("  Owner@Example.COM "));
    expect(result.status).toBe("sent");
    expect(signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: "owner@example.com" }),
    );
  });

  it("refuses any other address with the neutral error and sends nothing", async () => {
    const result = await sendSignInLink(idle, form("someone@else.com"));
    expect(result).toEqual({ status: "error" });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("refuses everyone when OWNER_EMAIL is not set", async () => {
    vi.stubEnv("OWNER_EMAIL", "");
    const result = await sendSignInLink(idle, form("owner@example.com"));
    expect(result).toEqual({ status: "error" });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("refuses malformed or missing emails", async () => {
    expect(await sendSignInLink(idle, form("not-an-email"))).toEqual({ status: "error" });
    expect(await sendSignInLink(idle, form())).toEqual({ status: "error" });
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("returns the neutral error when Supabase fails or throws", async () => {
    signInWithOtp.mockResolvedValueOnce({ error: { message: "rate limited" } });
    expect(await sendSignInLink(idle, form("owner@example.com"))).toEqual({ status: "error" });
    signInWithOtp.mockRejectedValueOnce(new Error("network"));
    expect(await sendSignInLink(idle, form("owner@example.com"))).toEqual({ status: "error" });
  });
});
