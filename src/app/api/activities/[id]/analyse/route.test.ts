// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const analyseAndSave = vi.fn();
const admin = { tag: "admin" };
vi.mock("@/lib/auth/require-user", () => ({
  requireUser: (...a: unknown[]) => requireUser(...a),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => admin }));
vi.mock("@/lib/analysis/server", () => ({
  analyseAndSave: (...a: unknown[]) => analyseAndSave(...a),
}));

import { POST } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const call = (id: string) =>
  POST(new Request(`https://stride.test/api/activities/${id}/analyse`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ ok: true, userId: "user-1" });
  analyseAndSave.mockReset().mockResolvedValue({ ok: true, verdict: "solid" });
});

describe("POST /api/activities/[id]/analyse", () => {
  it("returns the requireUser 401 and 429 without touching data, limited by the analyse bucket", async () => {
    requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Not signed in" }, { status: 401 }),
    });
    expect((await call(ID)).status).toBe(401);
    requireUser.mockResolvedValueOnce({
      ok: false,
      response: Response.json({ error: "Too many requests" }, { status: 429 }),
    });
    expect((await call(ID)).status).toBe(429);
    expect(requireUser).toHaveBeenCalledWith("analyse");
    expect(analyseAndSave).not.toHaveBeenCalled();
  });

  it("returns 404 for an id that is not a uuid", async () => {
    expect((await call("nope")).status).toBe(404);
    expect(analyseAndSave).not.toHaveBeenCalled();
  });

  it("returns 404 when the run is not found", async () => {
    analyseAndSave.mockResolvedValue({ ok: false, reason: "not_found" });
    const res = await call(ID);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  it("returns 200 with the verdict, using the session user id", async () => {
    const res = await call(ID);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ verdict: "solid" });
    expect(analyseAndSave).toHaveBeenCalledWith(admin, "user-1", ID);
  });

  it("returns 500 when saving failed", async () => {
    analyseAndSave.mockResolvedValue({ ok: false, reason: "failed" });
    const res = await call(ID);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Could not check this run" });
  });
});
