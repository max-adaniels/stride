// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeQuery, jsonRequest } from "../test-helpers";

const getUser = vi.fn();
const insert = vi.fn();
const from = vi.fn(() => ({ insert }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from }),
}));

import { POST } from "./route";

const post = (body: unknown) => POST(jsonRequest("/api/import-jobs", body));

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "owner@example.com" } } });
  insert.mockReset().mockReturnValue(fakeQuery({ data: { id: "job-9" }, error: null }));
});

describe("POST /api/import-jobs", () => {
  it("requires the owner", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post({ method: "zip" })).status).toBe(401);
    expect(insert).not.toHaveBeenCalled();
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
