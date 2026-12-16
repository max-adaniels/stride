// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const recheckBatch = vi.fn();
const admin = { tag: "admin" };
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: (...a: unknown[]) => requireUser(...a),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => admin }));
vi.mock("@/lib/analysis/recheck", () => ({
  recheckBatch: (...a: unknown[]) => recheckBatch(...a),
}));

import { POST } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const call = (body: unknown, raw?: string) =>
  POST(
    new Request("https://stride.test/api/analysis/recheck", {
      method: "POST",
      body: raw ?? JSON.stringify(body),
    }),
  );

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ ok: true, userId: "user-1" });
  recheckBatch.mockReset().mockResolvedValue({ processed: 20, failed: 0, nextAfterId: ID });
});

describe("POST /api/analysis/recheck", () => {
  it("returns the requireUser 401 and 429 without touching data, limited by the analyse bucket", async () => {
    requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Not signed in" }, { status: 401 }),
    });
    expect((await call({ afterId: null })).status).toBe(401);
    requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Too many requests" }, { status: 429 }),
    });
    expect((await call({ afterId: null })).status).toBe(429);
    expect(requireUser).toHaveBeenCalledWith("analyse");
    expect(recheckBatch).not.toHaveBeenCalled();
  });

  it.each([[{ afterId: "nope" }], [{}], [{ afterId: 5 }], [null]])(
    "returns 400 for body %j",
    async (body) => {
      const res = await call(body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Invalid request" });
      expect(recheckBatch).not.toHaveBeenCalled();
    },
  );

  it("returns 400 for a body that is not JSON", async () => {
    expect((await call(null, "{oops")).status).toBe(400);
  });

  it("runs the first batch for a null afterId, using the session user id", async () => {
    const res = await call({ afterId: null });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ processed: 20, failed: 0, nextAfterId: ID });
    expect(recheckBatch).toHaveBeenCalledWith(admin, "user-1", null);
  });

  it("returns 500 JSON when the batch throws", async () => {
    recheckBatch.mockRejectedValue(new Error("boom"));
    const res = await call({ afterId: null });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Could not re-check runs" });
  });

  it("passes a uuid afterId through", async () => {
    await call({ afterId: ID });
    expect(recheckBatch).toHaveBeenCalledWith(admin, "user-1", ID);
  });
});
