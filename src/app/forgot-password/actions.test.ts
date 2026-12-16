// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const resetPasswordForEmail = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { resetPasswordForEmail } }),
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ origin: "https://stride.test", "x-forwarded-for": "1.2.3.4" }),
}));
const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));

import { emailSubject, TOO_MANY } from "@/lib/rate-limit";
import { requestPasswordReset } from "./actions";

const form = (email: string) => {
  const f = new FormData();
  f.set("email", email);
  return f;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("requestPasswordReset", () => {
  it("sends a reset link back to /auth/confirm", async () => {
    expect(await requestPasswordReset(idle, form(" A@Example.com"))).toEqual({ status: "sent" });
    expect(resetPasswordForEmail).toHaveBeenCalledWith("a@example.com", {
      redirectTo: "https://stride.test/auth/confirm",
    });
    expect(rateLimit).toHaveBeenCalledWith("email", "1.2.3.4");
    expect(rateLimit).toHaveBeenCalledWith("email", emailSubject("a@example.com"));
  });

  it("says sent even when Supabase fails or the address is malformed", async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { message: "x" } });
    expect(await requestPasswordReset(idle, form("a@example.com"))).toEqual({ status: "sent" });
    expect(await requestPasswordReset(idle, form("nope"))).toEqual({ status: "sent" });
  });

  it("refuses when the IP is over the email limit", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    expect(await requestPasswordReset(idle, form("a@example.com"))).toEqual({
      status: "error",
      message: TOO_MANY,
    });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });
});
