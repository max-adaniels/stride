// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  updateResult: { data: [{ id: "x" }], error: null } as {
    data: { id: string }[] | null;
    error: { message: string } | null;
  },
  updates: [] as { values: unknown; id: unknown }[],
  touched: 0,
}));

const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: db.user } }) },
    from: () => {
      db.touched++;
      return {
        update: (values: unknown) => ({
          eq: (_col: string, id: unknown) => {
            db.updates.push({ values, id });
            return { select: async () => db.updateResult };
          },
        }),
      };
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

import { saveActivityEdit } from "./actions";

const ID = "11111111-1111-4111-8111-111111111111";
const form = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    name: "Morning run",
    runType: "easy",
    perceivedEffort: "5",
    notes: "",
    ...o,
  }))
    f.set(k, v);
  return f;
};
const idle = { status: "idle" as const };

beforeEach(() => {
  db.user = { id: "u1" };
  db.updateResult = { data: [{ id: ID }], error: null };
  db.updates = [];
  db.touched = 0;
  analysis.userId = "u1";
  analysis.userThrows = false;
  analysis.adminThrows = false;
  analysis.analyseAndSave.mockReset().mockResolvedValue({ ok: true, verdict: "solid" });
  redirect.mockClear();
});

describe("saveActivityEdit", () => {
  it("returns field errors and does not touch the database when invalid", async () => {
    const r = await saveActivityEdit(ID, idle, form({ name: "", perceivedEffort: "11" }));
    expect(r.status).toBe("error");
    expect(r.fieldErrors?.name).toBeTruthy();
    expect(r.fieldErrors?.perceivedEffort).toBeTruthy();
    expect(r.values?.name).toBe("");
    expect(db.touched).toBe(0);
  });

  it("refuses when signed out", async () => {
    db.user = null;
    const r = await saveActivityEdit(ID, idle, form());
    expect(r.formError).toBe("Not signed in");
    expect(db.touched).toBe(0);
  });

  it("rejects an id that is not a uuid", async () => {
    const r = await saveActivityEdit("nope", idle, form());
    expect(r.status).toBe("error");
    expect(db.touched).toBe(0);
  });

  it("updates only the editable columns for that id, then redirects to the run", async () => {
    await expect(saveActivityEdit(ID, idle, form({ notes: "Hot day" }))).rejects.toThrow(
      `REDIRECT:/activities/${ID}`,
    );
    expect(db.updates).toEqual([
      {
        id: ID,
        values: { name: "Morning run", run_type: "easy", perceived_effort: 5, notes: "Hot day" },
      },
    ]);
  });

  it("re-analyses the run for the signed-in user before redirecting", async () => {
    analysis.analyseAndSave.mockImplementation(async () => {
      expect(redirect).not.toHaveBeenCalled();
      return { ok: true, verdict: "solid" };
    });
    await expect(saveActivityEdit(ID, idle, form())).rejects.toThrow("REDIRECT");
    expect(analysis.analyseAndSave).toHaveBeenCalledWith(analysis.admin, "u1", ID);
  });

  it("still redirects when the analysis fails", async () => {
    analysis.analyseAndSave.mockResolvedValue({ ok: false, reason: "failed" });
    await expect(saveActivityEdit(ID, idle, form())).rejects.toThrow(`REDIRECT:/activities/${ID}`);
  });

  it("still redirects when the admin client cannot be created", async () => {
    analysis.adminThrows = true;
    await expect(saveActivityEdit(ID, idle, form())).rejects.toThrow(`REDIRECT:/activities/${ID}`);
  });

  it("still redirects when the user lookup rejects", async () => {
    analysis.userThrows = true;
    await expect(saveActivityEdit(ID, idle, form())).rejects.toThrow(`REDIRECT:/activities/${ID}`);
  });

  it("does not analyse when the update matches no rows", async () => {
    db.updateResult = { data: [], error: null };
    await saveActivityEdit(ID, idle, form());
    expect(analysis.analyseAndSave).not.toHaveBeenCalled();
  });

  it("skips the analysis when the user lookup finds nobody", async () => {
    analysis.userId = null;
    await expect(saveActivityEdit(ID, idle, form())).rejects.toThrow("REDIRECT");
    expect(analysis.analyseAndSave).not.toHaveBeenCalled();
  });

  it("does not analyse when the update fails", async () => {
    db.updateResult = { data: null, error: { message: "boom" } };
    await saveActivityEdit(ID, idle, form());
    expect(analysis.analyseAndSave).not.toHaveBeenCalled();
  });

  it("reports a missing run when row-level security hides it", async () => {
    db.updateResult = { data: [], error: null };
    const r = await saveActivityEdit(ID, idle, form());
    expect(r.formError).toMatch(/could not find/i);
  });

  it("keeps the entered values when the update fails", async () => {
    db.updateResult = { data: null, error: { message: "boom" } };
    const r = await saveActivityEdit(ID, idle, form({ name: "Keep me" }));
    expect(r.formError).toBeTruthy();
    expect(r.values?.name).toBe("Keep me");
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("saveActivityEdit refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await saveActivityEdit(ID, idle, form())).toMatchObject({
      status: "error",
      formError: TOO,
    });
    expect(limitAction).toHaveBeenCalledWith("write", "u1");
  });
});
