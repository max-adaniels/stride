// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signUp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signUp } }),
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

import { TOO_MANY } from "@/lib/rate-limit";
import { register } from "./actions";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const idle = { status: "idle" } as const;
const valid = { email: " New@Example.com ", password: "long enough", confirm: "long enough" };

beforeEach(() => {
  signUp.mockReset().mockResolvedValue({ data: {}, error: null });
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("register", () => {
  it("creates the account with a confirmation link back to /auth/confirm", async () => {
    expect(await register(idle, form(valid))).toEqual({
      status: "sent",
      email: "new@example.com",
    });
    expect(signUp).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "long enough",
      options: { emailRedirectTo: "https://stride.test/auth/confirm" },
    });
    expect(rateLimit).toHaveBeenCalledWith("register", "1.2.3.4");
  });

  it("needs a password of at least 8 characters", async () => {
    const r = await register(idle, form({ ...valid, password: "short", confirm: "short" }));
    expect(r.status).toBe("error");
    expect(r.fieldErrors?.password).toBe("Use at least 8 characters.");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("needs both passwords to match", async () => {
    const r = await register(idle, form({ ...valid, confirm: "something else" }));
    expect(r.fieldErrors?.confirm).toBe("Passwords don't match.");
    expect(r.email).toBe(" New@Example.com ");
    expect(signUp).not.toHaveBeenCalled();
  });

  it("needs a valid email", async () => {
    const r = await register(idle, form({ ...valid, email: "nope" }));
    expect(r.fieldErrors?.email).toBeTruthy();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("shows the same 'check your email' result for an address that already has an account", async () => {
    signUp.mockResolvedValue({ data: {}, error: { code: "user_already_exists" } });
    expect(await register(idle, form(valid))).toEqual({ status: "sent", email: "new@example.com" });
  });

  it("gives a general message for any other failure", async () => {
    signUp.mockResolvedValue({ data: {}, error: { code: "unexpected_failure" } });
    expect(await register(idle, form(valid))).toEqual({
      status: "error",
      message: "Could not create the account. Try again.",
      email: " New@Example.com ",
    });
  });

  it("refuses when the IP is over the register limit, without calling Supabase", async () => {
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 60 });
    expect(await register(idle, form(valid))).toEqual({
      status: "error",
      message: TOO_MANY,
      email: " New@Example.com ",
    });
    expect(signUp).not.toHaveBeenCalled();
  });
});
