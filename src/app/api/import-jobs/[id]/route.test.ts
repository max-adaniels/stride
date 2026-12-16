// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeQuery, jsonRequest } from "../../test-helpers";

const getUser = vi.fn();
const update = vi.fn();
const eq = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({ from: () => ({ update }) }),
}));

const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));
import { PATCH } from "./route";

const JOB = "11111111-1111-4111-8111-111111111111";
const body = {
  status: "done",
  imported: 2,
  duplicates: 1,
  failed: 1,
  totalFiles: 4,
  results: [{ file: "a.fit", status: "imported", activityId: "x", originalSaved: true }],
};
const patch = (b: unknown, id = JOB) =>
  PATCH(jsonRequest(`/api/import-jobs/${id}`, b, "PATCH"), { params: Promise.resolve({ id }) });

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true });
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "a@example.com" } } });
  eq.mockReset();
  update.mockReset().mockImplementation(() => {
    const q = fakeQuery({ data: [{ id: JOB }], error: null });
    q.eq = (...args: unknown[]) => {
      eq(...args);
      return q;
    };
    return q;
  });
});

describe("PATCH /api/import-jobs/[id]", () => {
  it("returns 401 without a session", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await patch(body)).status).toBe(401);
    expect(update).not.toHaveBeenCalled();
  });
  it("returns 429 with Retry-After when the user is over the rate limit", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    const res = await patch(body);
    expect(res.status).toBe(429);
    expect(rateLimit).toHaveBeenCalledWith("import", "user-1");
    expect(res.headers.get("Retry-After")).toBe("60");
  });
  it("updates counts, status and results for the user's own job only", async () => {
    const res = await patch(body);
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "done",
        imported: 2,
        duplicates: 1,
        failed: 1,
        total_files: 4,
        results: body.results,
      }),
    );
    expect(eq).toHaveBeenCalledWith("id", JOB);
    expect(eq).toHaveBeenCalledWith("user_id", "user-1");
  });
  it("returns 404 when no row matches (another user's job)", async () => {
    update.mockReturnValue(fakeQuery({ data: [], error: null }));
    expect((await patch(body)).status).toBe(404);
  });
  it("rejects a bad id, status or negative count", async () => {
    expect((await patch(body, "not-a-uuid")).status).toBe(400);
    expect((await patch({ ...body, status: "running" })).status).toBe(400);
    expect((await patch({ ...body, imported: -1 })).status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });
});
