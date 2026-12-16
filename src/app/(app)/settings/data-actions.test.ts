// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, called, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";

const getUser = vi.fn();
const signOut = vi.fn();
let admin = makeFakeDb();
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser, signOut } }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => admin.db }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { DELETE_TABLES } from "@/lib/data/delete-tables";
import { deleteEverything } from "./data-actions";

const names = (prefix: string, n: number) =>
  Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i}` }));

beforeEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
  signOut.mockReset();
  signOut.mockResolvedValue({ error: null });
  admin = makeFakeDb();
});

describe("deleteEverything", () => {
  it.each(["delete", " DELETE ", ""])("refuses %j", async (word) => {
    expect(await deleteEverything(word)).toEqual({ error: "Type DELETE to confirm." });
    expect(admin.calls).toEqual({});
  });

  it("deletes every table for this user with the admin client", async () => {
    await expect(deleteEverything("DELETE")).rejects.toThrow("REDIRECT:/login");
    expect([...DELETE_TABLES].sort()).toEqual(
      [
        "activities",
        "ai_summaries",
        "body_measurements",
        "findings",
        "import_jobs",
        "privacy_zones",
        "profiles",
      ].sort(),
    );
    for (const t of DELETE_TABLES) {
      const log = admin.calls[t]?.[0] ?? [];
      expect(called(log, "delete"), t).toBe(true);
      expect(called(log, "eq", "user_id", "u1"), t).toBe(true);
    }
  });

  it("leaves a fresh, empty profile row so the account still works after signing in again", async () => {
    await expect(deleteEverything("DELETE")).rejects.toThrow("REDIRECT:/login");
    const profileCalls = admin.calls["profiles"] ?? [];
    const inserted = profileCalls.find((log) => log.some(([m]) => m === "insert"));
    expect(inserted && argsOf(inserted, "insert")).toEqual([{ user_id: "u1" }]);
  });

  it("removes every stored file across pages", async () => {
    const pages: FakeResult[] = [{ data: names("f", 100) }, { data: names("g", 3) }];
    admin = makeFakeDb({ "storage:list": pages });
    await expect(deleteEverything("DELETE")).rejects.toThrow("REDIRECT:/login");
    const lists = admin.calls["storage:list"].map((l) => l[0][1]);
    expect(lists[0]).toEqual(["u1", { limit: 100, offset: 0 }]);
    expect(lists[1]).toEqual(["u1", { limit: 100, offset: 100 }]);
    const removed = admin.calls["storage:remove"].flatMap((l) => l[0][1][0] as string[]);
    expect(removed).toHaveLength(103);
    expect(removed).toContain("u1/f0");
    expect(removed).toContain("u1/g2");
  });

  it("signs out and goes to Login", async () => {
    await expect(deleteEverything("DELETE")).rejects.toThrow("REDIRECT:/login");
    expect(signOut).toHaveBeenCalled();
  });

  it("stops on a failed row delete", async () => {
    admin = makeFakeDb({ profiles: [{ error: { message: "boom" } }] });
    expect(await deleteEverything("DELETE")).toEqual({
      error: "Could not delete everything. Try again.",
    });
    expect(admin.calls["storage:list"]).toBeUndefined();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("stops when the file list fails", async () => {
    admin = makeFakeDb({ "storage:list": [{ error: { message: "boom" } }] });
    expect(await deleteEverything("DELETE")).toEqual({
      error: "Could not delete everything. Try again.",
    });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("requires a signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await deleteEverything("DELETE")).toEqual({ error: "Not signed in" });
    expect(admin.calls).toEqual({});
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("deleteEverything refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await deleteEverything("DELETE")).toEqual({ error: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
});
