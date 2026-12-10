// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { makeRun } from "../comparison/test-helpers";
import { analyseAndSave, loadAnalysisInput } from "./server";

const SELF = makeRun({ id: "act-1", startedAt: "2026-10-01T07:00:00Z" });
const HISTORY = { similar: [], earlierBests: {}, hasEarlierRun: false };
const load = vi.hoisted(() => ({
  loadRunSummary: vi.fn(),
  loadHistory: vi.fn(),
  loadBestEfforts: vi.fn(),
}));
vi.mock("../comparison/load", () => load);
load.loadRunSummary.mockImplementation(async () => SELF);
load.loadHistory.mockImplementation(async () => HISTORY);
load.loadBestEfforts.mockImplementation(async () => ({ "5km": 1500 }));

type Result = { data: unknown; error: unknown };

function makeAdmin(
  tables: Record<string, Result>,
  rpcResult: Result = { data: true, error: null },
) {
  const calls: Record<string, [string, unknown[]][]> = {};
  const rpc = vi.fn(async () => rpcResult);
  const from = (table: string) => {
    const log: [string, unknown[]][] = (calls[table] ??= []);
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order", "maybeSingle"]) {
      q[m] = (...args: unknown[]) => {
        log.push([m, args]);
        return q;
      };
    }
    q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(tables[table] ?? { data: null, error: null }).then(res, rej);
    return q;
  };
  return { admin: { from, rpc } as never, calls, rpc };
}

const ACTIVITY = {
  id: "act-1",
  sport: "running",
  run_type: null,
  source: "fit",
  distance_m: "5000",
  moving_s: "1500",
  is_run_walk: false,
  has_gps: true,
};
const tables = (): Record<string, Result> => ({
  activities: { data: ACTIVITY, error: null },
  activity_segments: {
    data: [
      {
        kind: "run",
        start_offset_s: "0",
        duration_s: "1500",
        distance_m: "5000",
        avg_hr: null,
        avg_cadence_spm: "170",
      },
    ],
    error: null,
  },
  activity_splits: {
    data: [
      { distance_m: "1000", duration_s: "300", pace_s_per_km: "300", elevation_change_m: null },
    ],
    error: null,
  },
  activity_streams: { data: { data: { nonsense: true } }, error: null },
  profiles: {
    data: {
      max_hr: 190,
      birth_year: null,
      resting_hr: null,
      hr_zone_method: "watch",
      hr_zone_bounds: null,
    },
    error: null,
  },
});

describe("loadAnalysisInput", () => {
  it("maps rows to the engine input and filters every query by user", async () => {
    const { admin, calls } = makeAdmin(tables());
    const input = await loadAnalysisInput(admin, "user-1", "act-1");
    expect(input).toMatchObject({
      sport: "running",
      runType: null,
      source: "fit",
      distanceM: 5000,
      movingS: 1500,
      isRunWalk: false,
      hasGps: true,
      stream: null,
      maxHr: 190,
    });
    expect(input?.segments[0]).toMatchObject({ durationS: 1500, avgHr: null, avgCadenceSpm: 170 });
    expect(input?.splits[0]).toMatchObject({ paceSPerKm: 300, elevationChangeM: null });
    expect(input?.zones).toHaveLength(5);
    for (const t of [
      "activities",
      "activity_segments",
      "activity_splits",
      "activity_streams",
      "profiles",
    ]) {
      expect(calls[t]).toContainEqual(["eq", ["user_id", "user-1"]]);
    }
    expect(calls.activity_segments).toContainEqual(["order", ["segment_index"]]);
    expect(calls.activity_splits).toContainEqual(["order", ["split_index"]]);
  });

  it("loads earlier runs relative to this run's own start, for the same user", async () => {
    const { admin } = makeAdmin(tables());
    const input = await loadAnalysisInput(admin, "user-1", "act-1");
    expect(load.loadRunSummary).toHaveBeenCalledWith(admin, "user-1", "act-1");
    expect(load.loadHistory).toHaveBeenCalledWith(admin, "user-1", SELF);
    expect(load.loadBestEfforts).toHaveBeenCalledWith(admin, "user-1", "act-1");
    expect(input?.comparison).toEqual({ self: SELF, ownBests: { "5km": 1500 }, history: HISTORY });
  });

  it("does not load comparisons for a non-running sport", async () => {
    load.loadHistory.mockClear();
    const t = tables();
    t.activities = { data: { ...ACTIVITY, sport: "walking" }, error: null };
    const input = await loadAnalysisInput(makeAdmin(t).admin, "user-1", "act-1");
    expect(input?.comparison).toBeNull();
    expect(load.loadHistory).not.toHaveBeenCalled();
  });

  it("returns null when the activity is missing", async () => {
    const t = tables();
    t.activities = { data: null, error: null };
    expect(await loadAnalysisInput(makeAdmin(t).admin, "user-1", "act-1")).toBeNull();
  });

  it("throws when a query errors", async () => {
    const t = tables();
    t.activity_splits = { data: null, error: { message: "x" } };
    await expect(loadAnalysisInput(makeAdmin(t).admin, "user-1", "act-1")).rejects.toThrow();
  });
});

describe("analyseAndSave", () => {
  it("saves findings through save_analysis and returns the verdict", async () => {
    const { admin, rpc } = makeAdmin(tables());
    const r = await analyseAndSave(admin, "user-1", "act-1");
    expect(r.ok).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(fn).toBe("save_analysis");
    expect(args).toMatchObject({
      p_user: "user-1",
      p_activity: "act-1",
      p_verdict: r.ok ? r.verdict : "",
      p_engine_version: expect.any(String),
    });
    for (const f of args.p_findings as Record<string, unknown>[]) {
      expect(Object.keys(f).sort()).toEqual(
        ["evidence", "explanation", "kind", "priority", "rule_code", "suggestion", "title"].sort(),
      );
      expect(typeof f.evidence).toBe("object");
      expect(f.evidence).not.toBeNull();
      expect(Number.isInteger(f.priority)).toBe(true);
    }
  });

  it("returns not_found when the activity is missing", async () => {
    const t = tables();
    t.activities = { data: null, error: null };
    const { admin, rpc } = makeAdmin(t);
    expect(await analyseAndSave(admin, "user-1", "act-1")).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns not_found when the RPC returns false", async () => {
    const { admin } = makeAdmin(tables(), { data: false, error: null });
    expect(await analyseAndSave(admin, "user-1", "act-1")).toEqual({
      ok: false,
      reason: "not_found",
    });
  });

  it("returns failed without throwing when a query errors or the RPC errors", async () => {
    const t = tables();
    t.activity_streams = { data: null, error: { message: "x" } };
    expect(await analyseAndSave(makeAdmin(t).admin, "user-1", "act-1")).toEqual({
      ok: false,
      reason: "failed",
    });
    const { admin } = makeAdmin(tables(), { data: null, error: { message: "y" } });
    expect(await analyseAndSave(admin, "user-1", "act-1")).toEqual({ ok: false, reason: "failed" });
  });

  it("returns failed when the client itself throws", async () => {
    const admin = {
      from: () => {
        throw new Error("boom");
      },
    } as never;
    expect(await analyseAndSave(admin, "user-1", "act-1")).toEqual({ ok: false, reason: "failed" });
  });

  it("logs the error message but no ids when it fails", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { admin } = makeAdmin(tables(), {
      data: null,
      error: { message: "rpc broke", code: "XX1" },
    });
    await analyseAndSave(admin, "user-1", "act-1");
    const logged = JSON.stringify(spy.mock.calls);
    expect(spy).toHaveBeenCalled();
    expect(logged).toContain("rpc broke");
    expect(logged).not.toContain("user-1");
    expect(logged).not.toContain("act-1");
    spy.mockRestore();
  });

  it("logs when the client itself throws", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const admin = {
      from: () => {
        throw new Error("boom");
      },
    } as never;
    await analyseAndSave(admin, "user-1", "act-1");
    expect(JSON.stringify(spy.mock.calls)).toContain("boom");
    spy.mockRestore();
  });
});
