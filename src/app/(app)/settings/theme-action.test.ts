import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const eq = vi.fn();
const update = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ update }));
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from }),
}));

import { saveTheme } from "./theme-action";

beforeEach(() => {
  for (const m of [getUser, eq, update, from, limitAction]) m.mockClear();
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  eq.mockResolvedValue({ error: null });
});

describe("saveTheme", () => {
  it("refuses an unknown theme without touching the database", async () => {
    expect(await saveTheme("neon" as never)).toEqual({ ok: false });
    expect(from).not.toHaveBeenCalled();
  });

  it("saves the theme on the signed-in user's own profile row", async () => {
    expect(await saveTheme("race")).toEqual({ ok: true });
    expect(from).toHaveBeenCalledWith("profiles");
    expect(update).toHaveBeenCalledWith({ theme: "race" });
    expect(eq).toHaveBeenCalledWith("user_id", "user-1");
  });

  it("refuses when signed out", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await saveTheme("race")).toEqual({ ok: false });
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses when rate-limited", async () => {
    limitAction.mockResolvedValueOnce("Too many requests");
    expect(await saveTheme("race")).toEqual({ ok: false });
    expect(update).not.toHaveBeenCalled();
  });

  it("reports a failed write", async () => {
    eq.mockResolvedValue({ error: { message: "boom" } });
    expect(await saveTheme("trail")).toEqual({ ok: false });
  });
});
