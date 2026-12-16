// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeQuery, jsonRequest } from "../test-helpers";

const getUser = vi.fn();
const insert = vi.fn();
const from = vi.fn(() => ({ insert }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from }),
}));

const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const post = (body: unknown) => POST(jsonRequest("/api/import-jobs", body));

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true });
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "a@example.com" } } });
  insert.mockReset().mockReturnValue(fakeQuery({ data: { id: "job-9" }, error: null }));
});

describe("POST /api/import-jobs", () => {
  it("returns 401 without a session", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post({ method: "zip" })).status).toBe(401);
    expect(insert).not.toHaveBeenCalled();
  });
  it("returns 429 with Retry-After when the user is over the rate limit", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    const res = await post({ method: "zip" });
    expect(res.status).toBe(429);
    expect(rateLimit).toHaveBeenCalledWith("import", "user-1");
    expect(res.headers.get("Retry-After")).toBe("60");
  });
  it("creates a running job for the signed-in user and returns its id", async () => {
    expect(await (await post({ method: "zip" })).json()).toEqual({ jobId: "job-9" });
    expect(insert).toHaveBeenCalledWith({ user_id: "user-1", method: "zip" });
  });
  it("rejects an unknown method", async () => {
    expect((await post({ method: "ftp" })).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });
  it("returns 500 when the insert fails", async () => {
    insert.mockReturnValue(fakeQuery({ data: null, error: { message: "x" } }));
    expect((await post({ method: "files" })).status).toBe(500);
  });
});
