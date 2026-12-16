// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { called, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";

const getUser = vi.fn();
let fake = makeFakeDb();
let admin = makeFakeDb();
const revalidatePath = vi.fn();
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from: fake.from }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => admin.db }));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => revalidatePath(p) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

import { deleteActivity } from "./delete-action";

const ID = "11111111-2222-4333-8444-555555555555";
const run = (o: Record<string, unknown> = {}): FakeResult => ({
  data: { id: ID, source: "fit", file_sha256: "abc", ...o },
});

function setup(
  queues: Record<string, FakeResult[]>,
  adminQueues: Record<string, FakeResult[]> = {},
) {
  fake = makeFakeDb(queues);
  admin = makeFakeDb(adminQueues);
}

beforeEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
  revalidatePath.mockReset();
});

describe("deleteActivity", () => {
  it("removes the run and its original file", async () => {
    setup({ activities: [run(), {}] });
    await expect(deleteActivity(ID)).rejects.toThrow("REDIRECT:/activities");
    const del = fake.calls.activities[1];
    expect(called(del, "delete")).toBe(true);
    expect(called(del, "eq", "id", ID)).toBe(true);
    expect(called(del, "eq", "user_id", "u1")).toBe(true);
    expect(called(fake.calls.activities[0], "eq", "user_id", "u1")).toBe(true);
    expect(admin.calls["storage:remove"]).toEqual([[["remove", [["u1/abc.fit"]]]]]);
    expect(revalidatePath.mock.calls.map((c) => c[0]).sort()).toEqual([
      "/",
      "/activities",
      "/trends",
    ]);
  });

  it("skips the file for a manual run", async () => {
    setup({ activities: [run({ source: "manual", file_sha256: null }), {}] });
    await expect(deleteActivity(ID)).rejects.toThrow("REDIRECT:/activities");
    expect(admin.calls["storage:remove"]).toBeUndefined();
  });

  it("still finishes when the file is already gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    setup({ activities: [run(), {}] }, { "storage:remove": [{ error: { message: "Not found" } }] });
    await expect(deleteActivity(ID)).rejects.toThrow("REDIRECT:/activities");
  });

  it("says it cannot find another user's or an unknown run", async () => {
    setup({ activities: [{ data: null }] });
    expect(await deleteActivity(ID)).toEqual({ error: "Could not find that run" });
    expect(fake.calls.activities).toHaveLength(1);
    expect(called(fake.calls.activities[0], "delete")).toBe(false);
  });

  it("rejects a non-UUID id", async () => {
    setup({});
    expect(await deleteActivity("abc")).toEqual({ error: "Could not find that run" });
    expect(fake.calls.activities).toBeUndefined();
  });

  it("reports a failed row delete", async () => {
    setup({ activities: [run(), { error: { message: "boom" } }] });
    expect(await deleteActivity(ID)).toEqual({ error: "Could not delete the run. Try again." });
    expect(admin.calls["storage:remove"]).toBeUndefined();
  });

  it("requires a signed-in user", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    setup({});
    expect(await deleteActivity(ID)).toEqual({ error: "Not signed in" });
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("deleteActivity refuses a user over the write limit before writing anything", async () => {
    setup({});
    limitAction.mockResolvedValueOnce(TOO);
    expect(await deleteActivity(ID)).toEqual({ error: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
});
