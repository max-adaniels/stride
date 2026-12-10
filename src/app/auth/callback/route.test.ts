// @vitest-environment node
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const exchangeCodeForSession = vi.fn();
const getUser = vi.fn();
const signOut = vi.fn();
const upsert = vi.fn();
const from = vi.fn(() => ({ upsert }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { exchangeCodeForSession, getUser, signOut },
    from,
  }),
}));

import { GET } from "./route";

const call = (query: string) => GET(new NextRequest(`https://stride.test/auth/callback${query}`));
const location = (res: Response) =>
  new URL(res.headers.get("location")!).pathname + new URL(res.headers.get("location")!).search;

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  for (const m of [exchangeCodeForSession, getUser, signOut, upsert, from]) m.mockClear();
  exchangeCodeForSession.mockResolvedValue({ error: null });
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "owner@example.com" } } });
  signOut.mockResolvedValue({ error: null });
  upsert.mockResolvedValue({ error: null });
});

describe("GET /auth/callback", () => {
  it("sends a missing code to the expired-link message", async () => {
    expect(location(await call(""))).toBe("/login?error=expired");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("sends a failed or reused code to the expired-link message", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "invalid grant" } });
    expect(location(await call("?code=abc"))).toBe("/login?error=expired");
  });

  it("signs out a non-owner and shows the neutral error", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2", email: "other@example.com" } } });
    expect(location(await call("?code=abc"))).toBe("/login?error=not-allowed");
    expect(signOut).toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("creates the profile row once for the owner and lands on the dashboard", async () => {
    expect(location(await call("?code=abc"))).toBe("/");
    expect(from).toHaveBeenCalledWith("profiles");
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "user-1" },
      { onConflict: "user_id", ignoreDuplicates: true },
    );
  });

  it("signs everyone out when OWNER_EMAIL is not set", async () => {
    vi.stubEnv("OWNER_EMAIL", "");
    expect(location(await call("?code=abc"))).toBe("/login?error=not-allowed");
    expect(signOut).toHaveBeenCalled();
  });
});
