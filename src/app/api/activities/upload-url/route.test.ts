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

import { POST } from "./route";

const SHA = "d".repeat(64);
const post = (body: unknown) => POST(jsonRequest("/api/activities/upload-url", body));

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "owner@example.com" } } });
  createSignedUploadUrl.mockReset().mockResolvedValue({
    data: { signedUrl: "https://x", token: "tok", path: `user-1/${SHA}.fit` },
    error: null,
  });
  storageFrom.mockClear();
});

describe("POST /api/activities/upload-url", () => {
  it("requires the owner", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post({ sha256: SHA, ext: "fit" })).status).toBe(401);
    getUser.mockResolvedValueOnce({ data: { user: { id: "u2", email: "x@example.com" } } });
    expect((await post({ sha256: SHA, ext: "fit" })).status).toBe(403);
    expect(createSignedUploadUrl).not.toHaveBeenCalled();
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
