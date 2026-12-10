// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getOwnerUserId = vi.fn();
const analyseAndSave = vi.fn();
vi.mock("@/lib/auth/require-owner", () => ({ getOwnerUserId: () => getOwnerUserId() }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ admin: true }) }));
vi.mock("./server", () => ({ analyseAndSave: (...a: unknown[]) => analyseAndSave(...a) }));

import { analyseAfterSave } from "./after-save";

beforeEach(() => {
  getOwnerUserId.mockReset().mockResolvedValue("owner-1");
  analyseAndSave.mockReset().mockResolvedValue({ ok: true });
});

describe("analyseAfterSave", () => {
  it("analyses the run for the owner", async () => {
    await analyseAfterSave("act-1");
    expect(analyseAndSave).toHaveBeenCalledWith({ admin: true }, "owner-1", "act-1");
  });

  it("does nothing when the user is not the owner", async () => {
    getOwnerUserId.mockResolvedValue(null);
    await analyseAfterSave("act-1");
    expect(analyseAndSave).not.toHaveBeenCalled();
  });

  it("does not throw and logs the message only when the analysis throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    analyseAndSave.mockRejectedValue(new Error("kaput"));
    await expect(analyseAfterSave("act-1")).resolves.toBeUndefined();
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).toContain("kaput");
    expect(logged).not.toContain("act-1");
    expect(logged).not.toContain("owner-1");
    spy.mockRestore();
  });
});
