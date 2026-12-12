// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateSession = vi.fn();
vi.mock("@/lib/supabase/middleware", () => ({
  updateSession: (r: NextRequest) => updateSession(r),
}));

import { middleware } from "./middleware";

const HEADER = "content-security-policy-report-only";
const nonceOf = (policy: string | null) => /'nonce-([^']+)'/.exec(policy ?? "")?.[1];

beforeEach(() => {
  updateSession.mockReset();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
});

describe("middleware security policy", () => {
  it("gives the page a nonce and sends the matching policy", async () => {
    let seen: NextRequest | undefined;
    updateSession.mockImplementation(async (r: NextRequest) => {
      seen = r;
      return NextResponse.next({ request: r });
    });
    const res = await middleware(new NextRequest("https://stride.example/"));
    const policy = res.headers.get(HEADER);
    const nonce = nonceOf(policy);
    expect(nonce).toBeTruthy();
    expect(seen!.headers.get("x-nonce")).toBe(nonce);
    expect(seen!.headers.get(HEADER)).toBe(policy);
    expect(policy).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
  });

  it("sends the policy on a redirect to sign-in too", async () => {
    updateSession.mockResolvedValue(NextResponse.redirect("https://stride.example/login"));
    const res = await middleware(new NextRequest("https://stride.example/"));
    expect(res.status).toBe(307);
    expect(nonceOf(res.headers.get(HEADER))).toBeTruthy();
  });

  it("uses a fresh nonce on every request", async () => {
    updateSession.mockImplementation(async (r: NextRequest) => NextResponse.next({ request: r }));
    const a = await middleware(new NextRequest("https://stride.example/"));
    const b = await middleware(new NextRequest("https://stride.example/"));
    expect(nonceOf(a.headers.get(HEADER))).not.toBe(nonceOf(b.headers.get(HEADER)));
  });
});
