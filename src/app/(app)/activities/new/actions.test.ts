// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  timezone: "Africa/Johannesburg" as string | null,
  insertResult: { data: { id: "act-9" }, error: null } as {
    data: { id: string } | null;
    error: { code?: string } | null;
  },
  inserted: [] as unknown[],
}));
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user } }) },
    from: (table: string) =>
      table === "profiles"
        ? {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: db.timezone ? { timezone: db.timezone } : null }),
              }),
            }),
          }
        : {
            insert: (row: unknown) => (
              db.inserted.push(row),
              { select: () => ({ single: async () => db.insertResult }) }
            ),
          },
  }),
}));
const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
);
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const analysis = vi.hoisted(() => ({
  userId: "u1" as string | null,
  userThrows: false,
  adminThrows: false,
  analyseAndSave: vi.fn(),
  admin: { tag: "admin" },
}));
vi.mock("@/lib/auth/require-user", () => ({
  getUserId: async () => {
    if (analysis.userThrows) throw new Error("network");
    return analysis.userId;
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => {
    if (analysis.adminThrows) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    return analysis.admin;
  },
}));
vi.mock("@/lib/analysis/server", () => ({ analyseAndSave: analysis.analyseAndSave }));

import { saveManualRun } from "./actions";

const form = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    date: "2020-01-05",
    time: "06:30",
    distanceKm: "5",
    duration: "25:00",
    ...o,
  }))
    f.set(k, v);
  return f;
};
const idle = { status: "idle" as const };

beforeEach(() => {
  db.user = { id: "u1" };
  db.timezone = "Africa/Johannesburg";
  db.insertResult = { data: { id: "act-9" }, error: null };
  db.inserted = [];
  redirect.mockClear();
  analysis.userId = "u1";
  analysis.userThrows = false;
  analysis.adminThrows = false;
  analysis.analyseAndSave.mockReset().mockResolvedValue({ ok: true, verdict: "solid" });
});

describe("saveManualRun", () => {
  it("saves with the user session and redirects to the new run", async () => {
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT:/activities/act-9");
    expect(db.inserted[0]).toMatchObject({
      user_id: "u1",
      source: "manual",
      started_at: "2020-01-05T04:30:00.000Z",
      moving_s: 1500,
      distance_m: 5000,
    });
  });
  it("analyses the new run for the signed-in user before redirecting", async () => {
    analysis.analyseAndSave.mockImplementation(async () => {
      expect(redirect).not.toHaveBeenCalled();
      return { ok: true, verdict: "solid" };
    });
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT:/activities/act-9");
    expect(analysis.analyseAndSave).toHaveBeenCalledWith(analysis.admin, "u1", "act-9");
  });
  it("still redirects when the analysis fails", async () => {
    analysis.analyseAndSave.mockResolvedValue({ ok: false, reason: "failed" });
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT:/activities/act-9");
  });
  it("still redirects when the admin client cannot be created", async () => {
    analysis.adminThrows = true;
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT:/activities/act-9");
  });
  it("still redirects when the user lookup rejects", async () => {
    analysis.userThrows = true;
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT:/activities/act-9");
  });
  it("skips the analysis when the user lookup finds nobody", async () => {
    analysis.userId = null;
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT");
    expect(analysis.analyseAndSave).not.toHaveBeenCalled();
  });
  it("returns field errors and the entered values, saving nothing", async () => {
    const s = await saveManualRun(idle, form({ distanceKm: "0", notes: "keep me" }));
    expect(s.status).toBe("error");
    expect(s.fieldErrors?.distanceKm).toBeTruthy();
    expect(s.values).toMatchObject({ distanceKm: "0", notes: "keep me" });
    expect(db.inserted).toHaveLength(0);
  });
  it("says so when the run already exists", async () => {
    db.insertResult = { data: null, error: { code: "23505" } };
    const s = await saveManualRun(idle, form());
    expect(s.formError).toBe("You already have a run at that time and duration");
    expect(s.values?.distanceKm).toBe("5");
  });
  it("reports other database errors without details", async () => {
    db.insertResult = { data: null, error: { code: "XX000" } };
    expect((await saveManualRun(idle, form())).formError).toBe(
      "Could not save the run. Try again.",
    );
  });
  it("needs a signed-in user", async () => {
    db.user = null;
    expect((await saveManualRun(idle, form())).formError).toBe("Not signed in");
  });
  it("falls back to Johannesburg time when there is no profile", async () => {
    db.timezone = null;
    await expect(saveManualRun(idle, form())).rejects.toThrow("REDIRECT");
    expect(db.inserted[0]).toMatchObject({ timezone: "Africa/Johannesburg" });
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("saveManualRun refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await saveManualRun(idle, form())).toMatchObject({ status: "error", formError: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
});
