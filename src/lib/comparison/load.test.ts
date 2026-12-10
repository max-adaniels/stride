// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadBestEfforts, loadHistory, loadRecentRuns, loadRunSummary, loadSplits } from "./load";
import { makeRun } from "./test-helpers";

type Result = { data: unknown; error: unknown };
type Call = [string, unknown[]];

/** Fake Supabase client: each table answers its queries in order from a queue of results. */
function makeDb(queues: Record<string, Result[]>) {
  const calls: Record<string, Call[][]> = {};
  const from = (table: string) => {
    const log: Call[] = [];
    (calls[table] ??= []).push(log);
    const q: Record<string, unknown> = {};
    for (const m of [
      "select",
      "eq",
      "in",
      "lt",
      "gte",
      "lte",
      "order",
      "limit",
      "maybeSingle",
      "not",
    ]) {
      q[m] = (...args: unknown[]) => {
        log.push([m, args]);
        return q;
      };
    }
    q.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) =>
      Promise.resolve(queues[table]?.shift() ?? { data: [], error: null }).then(res, rej);
    return q;
  };
  return { db: { from } as never, calls };
}

const row = (over: Record<string, unknown> = {}) => ({
  id: "r1",
  name: "Easy run",
  started_at: "2026-11-20T07:00:00Z",
  sport: "running",
  distance_m: "5000",
  moving_s: "1800",
  avg_hr: 150,
  avg_cadence_spm: "170",
  start_lat: "51.5",
  start_lng: "-0.1",
  is_run_walk: false,
  ...over,
});

const target = makeRun({ id: "target", startedAt: "2026-12-01T07:00:00Z" });

describe("loadRunSummary", () => {
  it("maps the stored row and fills running numbers for a run/walk run", async () => {
    const { db, calls } = makeDb({
      activities: [{ data: row({ id: "x", is_run_walk: true }), error: null }],
      activity_segments: [
        {
          data: [
            { activity_id: "x", kind: "run", duration_s: "600", distance_m: "1800", avg_hr: 170 },
            { activity_id: "x", kind: "walk", duration_s: "500", distance_m: "600", avg_hr: 140 },
            { activity_id: "x", kind: "run", duration_s: "20", distance_m: "60", avg_hr: 160 },
          ],
          error: null,
        },
      ],
    });
    const r = await loadRunSummary(db, "user-1", "x");
    expect(r).toMatchObject({ id: "x", distanceM: 5000, movingS: 1800, startLat: 51.5 });
    // Pace from stretches of 30 s or more; share from every run segment, as W1 does.
    expect(r?.running?.paceSPerKm).toBeCloseTo(600 / 1.8);
    expect(r?.running?.sharePercent).toBeCloseTo((620 / 1120) * 100);
    expect(r?.running?.avgHr).toBe(170);
    expect(calls.activities[0]).toContainEqual(["eq", ["user_id", "user-1"]]);
  });

  it("is null when the run is not this user's", async () => {
    const { db } = makeDb({ activities: [{ data: null, error: null }] });
    expect(await loadRunSummary(db, "user-1", "x")).toBeNull();
  });
});

describe("loadHistory", () => {
  it("asks only for earlier runs of the same sport within 15 percent", async () => {
    const { db, calls } = makeDb({});
    await loadHistory(db, "user-1", target);
    const q = calls.activities[0];
    expect(q).toContainEqual(["eq", ["user_id", "user-1"]]);
    expect(q).toContainEqual(["eq", ["sport", "running"]]);
    expect(q).toContainEqual(["lt", ["started_at", target.startedAt]]);
    expect(q).toContainEqual(["gte", ["distance_m", 4250]]);
    expect(q).toContainEqual(["lte", ["distance_m", 5750]]);
    expect(q).toContainEqual(["order", ["started_at", { ascending: false }]]);
    expect(q).toContainEqual(["limit", [500]]);
  });

  it("drops rows that are not really earlier, even if the query returns them", async () => {
    const { db } = makeDb({
      activities: [
        {
          data: [
            row({ id: "same-time", started_at: target.startedAt }),
            row({ id: "earlier" }),
            row({ id: "target" }),
          ],
          error: null,
        },
        { data: [{ id: "earlier" }], error: null },
      ],
    });
    const h = await loadHistory(db, "user-1", target);
    expect(h.similar.map((r) => r.id)).toEqual(["earlier"]);
    expect(h.hasEarlierRun).toBe(true);
  });

  it("fills running numbers for run/walk runs in one segment query", async () => {
    const { db, calls } = makeDb({
      activities: [
        {
          data: [row({ id: "rw", is_run_walk: true }), row({ id: "plain" })],
          error: null,
        },
        { data: [{ id: "rw" }], error: null },
      ],
      activity_segments: [
        {
          data: [
            { activity_id: "rw", kind: "run", duration_s: "900", distance_m: "2700", avg_hr: 172 },
          ],
          error: null,
        },
      ],
    });
    const h = await loadHistory(db, "user-1", target);
    expect(h.similar.find((r) => r.id === "rw")?.running?.sharePercent).toBe(100);
    expect(h.similar.find((r) => r.id === "plain")?.running).toBeNull();
    expect(calls.activity_segments).toHaveLength(1);
    expect(calls.activity_segments[0]).toContainEqual(["in", ["activity_id", ["rw"]]]);
  });

  it("takes the best earlier effort per distance from running sports only", async () => {
    const none = { data: [], error: null };
    const { db, calls } = makeDb({
      // One query per label, in order: 1km, 1mi, 5km, 10km, longest.
      best_efforts: [
        none,
        none,
        { data: [{ distance_label: "5km", value_s: "1850.5", value_m: null }], error: null },
        none,
        { data: [{ distance_label: "longest", value_s: null, value_m: "8000" }], error: null },
      ],
    });
    const h = await loadHistory(db, "user-1", target);
    expect(h.earlierBests).toEqual({ "5km": 1850.5, longest: 8000 });
    for (const q of calls.best_efforts) {
      expect(q).toContainEqual(["eq", ["user_id", "user-1"]]);
      expect(q).toContainEqual([
        "in",
        ["activities.sport", ["running", "trail_running", "treadmill"]],
      ]);
      expect(q).toContainEqual(["lt", ["activities.started_at", target.startedAt]]);
    }
  });

  it("asks the database for the single best value per distance, so a long history is never cut off", async () => {
    const { db, calls } = makeDb({});
    await loadHistory(db, "user-1", target);
    expect(calls.best_efforts).toHaveLength(5);
    const five = calls.best_efforts[2];
    expect(five).toContainEqual(["eq", ["distance_label", "5km"]]);
    expect(five).toContainEqual(["not", ["value_s", "is", null]]);
    expect(five).toContainEqual(["order", ["value_s", { ascending: true }]]);
    expect(five).toContainEqual(["limit", [1]]);
    const longest = calls.best_efforts[4];
    expect(longest).toContainEqual(["eq", ["distance_label", "longest"]]);
    expect(longest).toContainEqual(["order", ["value_m", { ascending: false }]]);
    expect(longest).toContainEqual(["limit", [1]]);
  });

  it("fills running numbers for the last five run/walk runs, even past the five most recent runs", async () => {
    const ids = ["p1", "p2", "p3", "p4", "rw1", "rw2", "rw3"];
    const { db, calls } = makeDb({
      activities: [
        {
          data: ids.map((id) => row({ id, is_run_walk: id.startsWith("rw") })),
          error: null,
        },
        { data: [{ id: "p1" }], error: null },
      ],
    });
    await loadHistory(db, "user-1", target);
    const inCall = calls.activity_segments[0].find(([m]) => m === "in");
    expect(inCall?.[1][1]).toEqual(expect.arrayContaining(["rw1", "rw2", "rw3"]));
  });

  it("reports no earlier run when there is none", async () => {
    const { db } = makeDb({});
    const h = await loadHistory(db, "user-1", target);
    expect(h).toEqual({ similar: [], earlierBests: {}, hasEarlierRun: false });
  });

  it("throws on a query error", async () => {
    const { db } = makeDb({ activities: [{ data: null, error: { message: "boom" } }] });
    await expect(loadHistory(db, "user-1", target)).rejects.toThrow("boom");
  });
});

describe("loadBestEfforts", () => {
  it("returns this run's own best efforts", async () => {
    const { db, calls } = makeDb({
      best_efforts: [
        {
          data: [
            { distance_label: "1km", value_s: "330", value_m: null },
            { distance_label: "longest", value_s: null, value_m: "5000" },
          ],
          error: null,
        },
      ],
    });
    expect(await loadBestEfforts(db, "user-1", "act-1")).toEqual({ "1km": 330, longest: 5000 });
    expect(calls.best_efforts[0]).toContainEqual(["eq", ["activity_id", "act-1"]]);
    expect(calls.best_efforts[0]).toContainEqual(["eq", ["user_id", "user-1"]]);
  });
});

describe("loadRecentRuns", () => {
  it("returns this user's latest runs of any sport, newest first", async () => {
    const { db, calls } = makeDb({
      activities: [{ data: [row({ id: "b" }), row({ id: "a", sport: "walking" })], error: null }],
    });
    const runs = await loadRecentRuns(db, "user-1", 50);
    expect(runs.map((r) => [r.id, r.sport])).toEqual([
      ["b", "running"],
      ["a", "walking"],
    ]);
    expect(calls.activities[0]).toContainEqual(["eq", ["user_id", "user-1"]]);
    expect(calls.activities[0]).toContainEqual(["order", ["started_at", { ascending: false }]]);
    expect(calls.activities[0]).toContainEqual(["limit", [50]]);
  });
});

describe("loadSplits", () => {
  it("returns each km's pace in order for this user's run", async () => {
    const { db, calls } = makeDb({
      activity_splits: [
        {
          data: [
            { split_index: 1, pace_s_per_km: "360" },
            { split_index: 2, pace_s_per_km: 350 },
          ],
          error: null,
        },
      ],
    });
    expect(await loadSplits(db, "user-1", "act-1")).toEqual([
      { km: 1, paceSPerKm: 360 },
      { km: 2, paceSPerKm: 350 },
    ]);
    expect(calls.activity_splits[0]).toContainEqual(["eq", ["activity_id", "act-1"]]);
    expect(calls.activity_splits[0]).toContainEqual(["eq", ["user_id", "user-1"]]);
    expect(calls.activity_splits[0]).toContainEqual(["order", ["split_index"]]);
  });
});
