// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));

import { getOwnerUserId, requireOwner } from "./require-owner";

beforeEach(() => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.com");
  getUser.mockReset();
});

describe("requireOwner", () => {
  it("returns 401 without a session", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    const r = await requireOwner();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });
  it("returns 403 for a signed-in non-owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2", email: "other@example.com" } } });
    const r = await requireOwner();
    if (r.ok) throw new Error("should not be ok");
    expect(r.response.status).toBe(403);
  });
  it("returns 403 when OWNER_EMAIL is not set", async () => {
    vi.stubEnv("OWNER_EMAIL", "");
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "owner@example.com" } } });
    const r = await requireOwner();
    if (r.ok) throw new Error("should not be ok");
    expect(r.response.status).toBe(403);
  });
  it("returns the user id for the owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "Owner@Example.com " } } });
    expect(await requireOwner()).toMatchObject({ ok: true, userId: "u1" });
  });
});

describe("getOwnerUserId", () => {
  it("returns null without a session", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await getOwnerUserId()).toBeNull();
  });
  it("returns null for a non-owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u2", email: "other@example.com" } } });
    expect(await getOwnerUserId()).toBeNull();
  });
  it("returns null when OWNER_EMAIL is not set", async () => {
    vi.stubEnv("OWNER_EMAIL", "");
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "owner@example.com" } } });
    expect(await getOwnerUserId()).toBeNull();
  });
  it("returns the user id for the owner", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1", email: "owner@example.com" } } });
    expect(await getOwnerUserId()).toBe("u1");
  });
});
