import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION } from "./config";

const analyseAndSave = vi.fn();
vi.mock("./server", () => ({ analyseAndSave: (...a: unknown[]) => analyseAndSave(...a) }));

import { countStale, recheckBatch } from "./recheck";

const ids = Array.from({ length: 45 }, (_, i) => `id-${String(i).padStart(2, "0")}`);

/** A fake admin client holding `ids`, honouring user filter, id > afterId and limit. */
function fakeAdmin(rows = ids) {
  const calls: { eq: unknown[][]; order: unknown[]; gt: unknown[] } = {
    eq: [],
    order: [],
    gt: [],
  };
  const admin = {
    from: (table: string) => {
      expect(table).toBe("activities");
      let after: string | null = null;
      const q = {
        select: () => q,
        eq: (...a: unknown[]) => {
          calls.eq.push(a);
          return q;
        },
        order: (...a: unknown[]) => {
          calls.order = a;
          return q;
        },
        gt: (...a: unknown[]) => {
          calls.gt = a;
          after = a[1] as string;
          return q;
        },
        limit: async (n: number) => ({
          data: rows
            .filter((id) => after == null || id > after)
            .slice(0, n)
            .map((id) => ({ id })),
          error: null,
        }),
      };
      return q;
    },
  };
  return { admin: admin as never, calls };
}

beforeEach(() => {
  analyseAndSave.mockReset().mockResolvedValue({ ok: true, verdict: "solid" });
});

describe("recheckBatch", () => {
  it("walks 45 runs in batches of 20: two next ids, then null", async () => {
    const { admin, calls } = fakeAdmin();
    const first = await recheckBatch(admin, "user-1", null);
    expect(first).toEqual({ processed: 20, failed: 0, nextAfterId: "id-19" });
    const second = await recheckBatch(admin, "user-1", first.nextAfterId);
    expect(second).toEqual({ processed: 20, failed: 0, nextAfterId: "id-39" });
    const third = await recheckBatch(admin, "user-1", second.nextAfterId);
    expect(third).toEqual({ processed: 5, failed: 0, nextAfterId: null });
    expect(analyseAndSave).toHaveBeenCalledTimes(45);
    expect(calls.eq).toContainEqual(["user_id", "user-1"]);
    expect(calls.order).toEqual(["id", { ascending: true }]);
  });

  it("counts a failed run and carries on with the rest of the batch", async () => {
    analyseAndSave.mockImplementation(async (_a, _u, id: string) =>
      id === "id-03" ? { ok: false, reason: "failed" } : { ok: true, verdict: "solid" },
    );
    const { admin } = fakeAdmin();
    const result = await recheckBatch(admin, "user-1", null);
    expect(result).toEqual({ processed: 20, failed: 1, nextAfterId: "id-19" });
    expect(analyseAndSave).toHaveBeenCalledTimes(20);
  });

  it("returns null when the last batch is exactly empty", async () => {
    const { admin } = fakeAdmin([]);
    expect(await recheckBatch(admin, "user-1", null)).toEqual({
      processed: 0,
      failed: 0,
      nextAfterId: null,
    });
  });
});

describe("countStale", () => {
  function fakeSupabase(profileUpdatedAt: string | null, count: number | null) {
    const orArg: string[] = [];
    const supabase = {
      from: (table: string) => {
        if (table === "profiles") {
          const q = {
            select: () => q,
            eq: () => q,
            maybeSingle: async () => ({
              data: profileUpdatedAt ? { updated_at: profileUpdatedAt } : null,
              error: null,
            }),
          };
          return q;
        }
        const q = {
          select: () => q,
          eq: () => q,
          or: (f: string) => {
            orArg.push(f);
            return Promise.resolve({ count, error: null });
          },
        };
        return q;
      },
    };
    return { supabase: supabase as never, orArg };
  }

  it("counts old-version, never-analysed and older-than-settings runs", async () => {
    const { supabase, orArg } = fakeSupabase("2026-12-01T00:00:00+00:00", 3);
    expect(await countStale(supabase, "user-1")).toBe(3);
    expect(orArg[0]).toContain("engine_version.is.null");
    expect(orArg[0]).toContain(`engine_version.neq.${ENGINE_VERSION}`);
    expect(orArg[0]).toContain("analysed_at.is.null");
    expect(orArg[0]).toContain('analysed_at.lt."2026-12-01T00:00:00+00:00"');
  });

  it("skips the settings comparison when there is no profile", async () => {
    const { supabase, orArg } = fakeSupabase(null, 2);
    expect(await countStale(supabase, "user-1")).toBe(2);
    expect(orArg[0]).not.toContain("analysed_at.lt");
  });

  it("returns 0 when the count is missing", async () => {
    const { supabase } = fakeSupabase(null, null);
    expect(await countStale(supabase, "user-1")).toBe(0);
  });
});
