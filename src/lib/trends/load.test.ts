// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loadCurrentBests, loadLastRun, loadRunDates, loadTrendRuns } from "./load";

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
      "gte",
      "not",
      "order",
      "limit",
      "range",
      "maybeSingle",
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

const activity = (over: Record<string, unknown> = {}) => ({
  id: "a1",
  name: "Morning run",
  started_at: "2026-11-02T05:00:00Z",
  distance_m: "5000.0",
  moving_s: 1800,
  avg_hr: 150,
  hr_zone_seconds: [600, 600, 300, 300, 0],
  is_run_walk: false,
  ...over,
});

const hasCall = (log: Call[], m: string, ...args: unknown[]) =>
  log.some(([name, a]) => name === m && JSON.stringify(a) === JSON.stringify(args));

describe("loadTrendRuns", () => {
  it("reads this user's running activities from a date, oldest first", async () => {
    const { db, calls } = makeDb({ activities: [{ data: [activity()], error: null }] });
    const runs = await loadTrendRuns(db, "u1", "2026-10-01T22:00:00.000Z");
    expect(runs).toEqual([
      {
        id: "a1",
        name: "Morning run",
        startedAt: "2026-11-02T05:00:00Z",
        distanceM: 5000,
        movingS: 1800,
        avgHr: 150,
        zoneSeconds: [600, 600, 300, 300, 0],
        isRunWalk: false,
        running: null,
      },
    ]);
    const log = calls.activities[0];
    expect(hasCall(log, "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(log, "in", "sport", ["running", "trail_running", "treadmill"])).toBe(true);
    expect(hasCall(log, "gte", "started_at", "2026-10-01T22:00:00.000Z")).toBe(true);
    expect(hasCall(log, "order", "started_at", { ascending: true })).toBe(true);
    // A tie-breaker, so pages never repeat or skip runs that share a start time.
    expect(hasCall(log, "order", "id", { ascending: true })).toBe(true);
  });

  it("reads every page past 1,000 rows", async () => {
    const page = (n: number, start: number) =>
      Array.from({ length: n }, (_, i) => activity({ id: `a${start + i}` }));
    const { db, calls } = makeDb({
      activities: [
        { data: page(1000, 0), error: null },
        { data: page(5, 1000), error: null },
      ],
    });
    const runs = await loadTrendRuns(db, "u1", null);
    expect(runs).toHaveLength(1005);
    expect(hasCall(calls.activities[0], "range", 0, 999)).toBe(true);
    expect(hasCall(calls.activities[1], "range", 1000, 1999)).toBe(true);
    expect(calls.activities[0].some(([m]) => m === "gte")).toBe(false);
  });

  it("fills running numbers for run/walk runs from their segments", async () => {
    const { db, calls } = makeDb({
      activities: [{ data: [activity({ id: "rw", is_run_walk: true })], error: null }],
      activity_segments: [
        {
          data: [
            { activity_id: "rw", kind: "run", duration_s: "240", distance_m: "600", avg_hr: 160 },
            { activity_id: "rw", kind: "walk", duration_s: "60", distance_m: "100", avg_hr: 130 },
          ],
          error: null,
        },
      ],
    });
    const [run] = await loadTrendRuns(db, "u1", null);
    expect(run.running).toMatchObject({ paceSPerKm: 400, avgHr: 160 });
    expect(hasCall(calls.activity_segments[0], "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(calls.activity_segments[0], "in", "activity_id", ["rw"])).toBe(true);
  });

  it("throws on a query error", async () => {
    const { db } = makeDb({ activities: [{ data: null, error: { message: "boom" } }] });
    await expect(loadTrendRuns(db, "u1", null)).rejects.toThrow("boom");
  });
});

describe("loadLastRun", () => {
  it("returns null with no running activities", async () => {
    const { db } = makeDb({ activities: [{ data: null, error: null }] });
    expect(await loadLastRun(db, "u1")).toBeNull();
  });

  it("returns the latest run with its most important finding", async () => {
    const { db, calls } = makeDb({
      activities: [
        {
          data: {
            id: "a9",
            name: "Evening run",
            started_at: "2026-12-01T16:00:00Z",
            distance_m: "5200.0",
            moving_s: 2000,
            avg_pace_s_per_km: "384.62",
            verdict: "needs_attention",
            route_geojson: null,
          },
          error: null,
        },
      ],
      findings: [
        {
          data: [
            { rule_code: "W1", kind: "info", title: "Run/walk pattern", priority: 80 },
            { rule_code: "H1", kind: "strength", title: "Steady heart rate", priority: 25 },
            { rule_code: "C1", kind: "watch", title: "Low cadence", priority: 55 },
            { rule_code: "P2", kind: "problem", title: "Faded", priority: 10 },
          ],
          error: null,
        },
      ],
    });
    const run = await loadLastRun(db, "u1");
    expect(run).toMatchObject({
      id: "a9",
      name: "Evening run",
      distanceM: 5200,
      movingS: 2000,
      paceSPerKm: 384.62,
      verdict: "needs_attention",
      topFinding: { kind: "problem", title: "Faded" },
    });
    expect(hasCall(calls.activities[0], "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(calls.activities[0], "order", "started_at", { ascending: false })).toBe(true);
    expect(hasCall(calls.findings[0], "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(calls.findings[0], "eq", "activity_id", "a9")).toBe(true);
  });

  it("prefers a Watch over a Strength and skips info", async () => {
    const base = {
      id: "a9",
      name: "Run",
      started_at: "2026-12-01T16:00:00Z",
      distance_m: 5000,
      moving_s: 1800,
      avg_pace_s_per_km: 360,
      verdict: "solid",
      route_geojson: null,
    };
    const { db } = makeDb({
      activities: [{ data: base, error: null }],
      findings: [
        {
          data: [
            { rule_code: "H1", kind: "strength", title: "Steady", priority: 25 },
            { rule_code: "C1", kind: "watch", title: "Low cadence", priority: 55 },
          ],
          error: null,
        },
      ],
    });
    expect((await loadLastRun(db, "u1"))?.topFinding?.title).toBe("Low cadence");

    const only = makeDb({
      activities: [{ data: base, error: null }],
      findings: [
        { data: [{ rule_code: "W1", kind: "info", title: "Pattern", priority: 80 }], error: null },
      ],
    });
    expect((await loadLastRun(only.db, "u1"))?.topFinding).toBeNull();
  });
});

describe("loadCurrentBests", () => {
  it("asks once per distance and returns the best of each that exists", async () => {
    const { db, calls } = makeDb({
      best_efforts: [
        {
          data: [
            {
              distance_label: "1km",
              value_s: "290.5",
              value_m: null,
              achieved_at: "2026-11-02T05:10:00Z",
              activity_id: "a1",
            },
          ],
          error: null,
        },
        { data: [], error: null },
        {
          data: [
            {
              distance_label: "5km",
              value_s: "1700",
              value_m: null,
              achieved_at: "2026-11-09T05:00:00Z",
              activity_id: "a2",
            },
          ],
          error: null,
        },
        { data: [], error: null },
        {
          data: [
            {
              distance_label: "longest",
              value_s: null,
              value_m: "8200",
              achieved_at: "2026-11-20T05:00:00Z",
              activity_id: "a3",
            },
          ],
          error: null,
        },
      ],
    });
    const bests = await loadCurrentBests(db, "u1");
    expect(bests).toEqual([
      { label: "1km", value: 290.5, activityId: "a1", achievedAt: "2026-11-02T05:10:00Z" },
      { label: "5km", value: 1700, activityId: "a2", achievedAt: "2026-11-09T05:00:00Z" },
      { label: "longest", value: 8200, activityId: "a3", achievedAt: "2026-11-20T05:00:00Z" },
    ]);
    expect(calls.best_efforts).toHaveLength(5);
    expect(hasCall(calls.best_efforts[0], "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(calls.best_efforts[4], "order", "value_m", { ascending: false })).toBe(true);
    expect(hasCall(calls.best_efforts[0], "order", "value_s", { ascending: true })).toBe(true);
  });
});

describe("loadRunDates", () => {
  it("reads every page of this user's running start times as local dates", async () => {
    const page = Array.from({ length: 1000 }, (_, i) => ({
      started_at: "2026-11-02T23:30:00Z",
      i,
    }));
    const { db, calls } = makeDb({
      activities: [
        { data: page, error: null },
        { data: [{ started_at: "2026-11-03T05:00:00Z" }], error: null },
      ],
    });
    const dates = await loadRunDates(db, "u1", "Africa/Johannesburg");
    expect(dates).toHaveLength(1001);
    // 23:30 UTC is 01:30 the next day in Johannesburg.
    expect(dates[0]).toBe("2026-11-03");
    const log = calls.activities[0];
    expect(hasCall(log, "select", "started_at")).toBe(true);
    expect(hasCall(log, "eq", "user_id", "u1")).toBe(true);
    expect(hasCall(log, "in", "sport", ["running", "trail_running", "treadmill"])).toBe(true);
    expect(hasCall(log, "order", "started_at", { ascending: true })).toBe(true);
    expect(hasCall(log, "order", "id", { ascending: true })).toBe(true);
    expect(hasCall(calls.activities[1], "range", 1000, 1999)).toBe(true);
  });
});
