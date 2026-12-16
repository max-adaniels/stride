// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { jsonRequest } from "../../test-helpers";

const getUser = vi.fn();
const createSignedUploadUrl = vi.fn();
const storageFrom = vi.fn(() => ({ createSignedUploadUrl }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ storage: { from: storageFrom } }),
}));

const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const SHA = "d".repeat(64);
const post = (body: unknown) => POST(jsonRequest("/api/activities/upload-url", body));

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true });
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "a@example.com" } } });
  createSignedUploadUrl.mockReset().mockResolvedValue({
    data: { signedUrl: "https://x", token: "tok", path: `user-1/${SHA}.fit` },
    error: null,
  });
  storageFrom.mockClear();
});

describe("POST /api/activities/upload-url", () => {
  it("returns 401 without a session", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post({ sha256: SHA, ext: "fit" })).status).toBe(401);
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
  });
  it("returns 429 with Retry-After when the user is over the rate limit", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    const res = await post({ sha256: SHA, ext: "fit" });
    expect(res.status).toBe(429);
    expect(rateLimit).toHaveBeenCalledWith("import", "user-1");
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("signs a path inside the user's own folder in the private bucket", async () => {
    const res = await post({ sha256: SHA, ext: "fit" });
    expect(await res.json()).toEqual({ path: `user-1/${SHA}.fit`, token: "tok" });
    expect(storageFrom).toHaveBeenCalledWith("fit-originals");
    expect(createSignedUploadUrl).toHaveBeenCalledWith(`user-1/${SHA}.fit`, { upsert: true });
  });

  it.each([
    [{ sha256: "../../etc/passwd", ext: "fit" }],
    [{ sha256: SHA, ext: "exe" }],
    [{ sha256: SHA }],
  ])("rejects invalid input %j", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it("returns 500 when signing fails", async () => {
    createSignedUploadUrl.mockResolvedValue({ data: null, error: { message: "nope" } });
    expect((await post({ sha256: SHA, ext: "gpx" })).status).toBe(500);
  });
});
