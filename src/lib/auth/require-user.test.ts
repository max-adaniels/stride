// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));
const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const { tooManyRequests } =
    await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { rateLimit: (...a: unknown[]) => rateLimit(...a), tooManyRequests };
});
vi.mock("server-only", () => ({}));

import { getUserId, requireUser } from "./require-user";

beforeEach(() => {
  getUser.mockReset();
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("requireUser", () => {
  it("returns 401 without a session", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const r = await requireUser();
    if (r.ok) throw new Error("should not be ok");
    expect(r.response.status).toBe(401);
  });
  it("returns the user id for any signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2", email: "anyone@example.com" } } });
    expect(await requireUser()).toMatchObject({ ok: true, userId: "u2" });
    expect(rateLimit).not.toHaveBeenCalled();
  });
  it("counts the request against the user's bucket when one is given", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2" } } });
    expect(await requireUser("import")).toMatchObject({ ok: true });
    expect(rateLimit).toHaveBeenCalledWith("import", "u2");
  });
  it("returns 429 with Retry-After when the user is over the limit", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2" } } });
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 30 });
    const r = await requireUser("import");
    if (r.ok) throw new Error("should not be ok");
    expect(r.response.status).toBe(429);
    expect(r.response.headers.get("Retry-After")).toBe("30");
  });
});

describe("getUserId", () => {
  it("is the session user's id, or null when signed out", async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: "u3" } } });
    expect(await getUserId()).toBe("u3");
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect(await getUserId()).toBeNull();
  });
});
