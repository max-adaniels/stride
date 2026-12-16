// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const verifyOtp = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { verifyOtp } }),
}));

import { GET } from "./route";

const call = (query: string) => GET(new NextRequest(`https://stride.test/auth/confirm${query}`));
const location = (res: Response) => {
  const url = new URL(res.headers.get("location")!);
  return url.pathname + url.search;
};

beforeEach(() => {
  verifyOtp.mockReset().mockResolvedValue({ error: null });
});

describe("GET /auth/confirm", () => {
  it("sends a link without a token to login as expired", async () => {
    expect(location(await call("?type=email"))).toBe("/login?error=expired");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("refuses link types other than sign-up confirmation and recovery", async () => {
    expect(location(await call("?token_hash=abc&type=magiclink"))).toBe("/login?error=expired");
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("sends an expired or used token to login as expired", async () => {
    verifyOtp.mockResolvedValue({ error: { code: "otp_expired" } });
    expect(location(await call("?token_hash=abc&type=email"))).toBe("/login?error=expired");
  });

  it("confirms a new account and opens the dashboard", async () => {
    const res = await call("?token_hash=abc&type=email");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc" });
    expect(location(res)).toBe("/");
    expect(res.headers.get("set-cookie") ?? "").not.toContain("stride-recovery");
  });

  it("opens a recovery link on the new-password page with a short-lived recovery cookie", async () => {
    const res = await call("?token_hash=abc&type=recovery");
    expect(verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "abc" });
    expect(location(res)).toBe("/reset-password");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("stride-recovery=1");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Max-Age=900");
  });

  it("ignores any extra redirect parameter", async () => {
    expect(location(await call("?token_hash=abc&type=email&next=https://evil.test"))).toBe("/");
  });
});
