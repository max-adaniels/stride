// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const signOut = vi.fn().mockResolvedValue({ error: null });
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { signOut } }),
}));

import { POST } from "./route";

describe("POST /auth/signout", () => {
  it("signs out and redirects to /login", async () => {
    const res = await POST(new NextRequest("https://stride.test/auth/signout", { method: "POST" }));
    expect(signOut).toHaveBeenCalled();
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/login");
  });
});
