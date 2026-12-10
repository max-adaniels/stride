import { describe, expect, it, vi } from "vitest";
import { makeRun } from "@/lib/comparison/test-helpers";
import { getActivityDetail, isUuid, zonesForProfile } from "./detail";

const load = vi.hoisted(() => ({
  loadRunSummary: vi.fn(),
  loadHistory: vi.fn(),
  loadBestEfforts: vi.fn(),
}));
vi.mock("@/lib/comparison/load", () => load);

const ID = "11111111-1111-4111-8111-111111111111";

function fakeSupabase(tables: Record<string, unknown>, failing: string[] = []) {
  const from = vi.fn((table: string) => {
    const error = failing.includes(table) ? { message: `${table} failed` } : null;
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq", "order"]) builder[m] = () => builder;
    builder.maybeSingle = async () => ({ data: tables[table] ?? null, error });
    builder.then = (resolve: (v: unknown) => unknown) =>
      resolve({ data: tables[table] ?? [], error });
    return builder;
  });
  return { client: { from } as never, from };
}

describe("isUuid", () => {
  it("accepts uuids and rejects other text", () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid("abc")).toBe(false);
    expect(isUuid("../etc/passwd")).toBe(false);
  });
});

describe("getActivityDetail", () => {
  it("returns null for a non-uuid without calling Supabase", async () => {
    const { client, from } = fakeSupabase({});
    expect(await getActivityDetail(client, "abc")).toBeNull();
    expect(from).not.toHaveBeenCalled();
  });

  it("returns null when no row is visible", async () => {
    const { client } = fakeSupabase({ activities: null });
    expect(await getActivityDetail(client, ID)).toBeNull();
  });

  it("loads related rows and ignores a malformed stream", async () => {
    const { client } = fakeSupabase({
      activities: { id: ID, name: "Run" },
      activity_splits: [{ split_index: 1 }],
      activity_streams: { data: { t: [1, 2], lat: [1] } },
    });
    const detail = await getActivityDetail(client, ID);
    expect(detail?.activity.name).toBe("Run");
    expect(detail?.splits).toHaveLength(1);
    expect(detail?.stream).toBeNull();
  });

  it("parses a valid stream", async () => {
    const col = [null, null];
    const { client } = fakeSupabase({
      activities: { id: ID, name: "Run" },
      activity_streams: {
        data: {
          t: [0, 5],
          lat: col,
          lng: col,
          dist: [0, 10],
          alt: col,
          hr: col,
          cad: col,
          spd: col,
        },
      },
    });
    const detail = await getActivityDetail(client, ID);
    expect(detail?.stream?.t).toEqual([0, 5]);
  });
});

describe("getActivityDetail comparison", () => {
  it("builds the comparison from this run's owner, summary, history and bests", async () => {
    const self = makeRun({ id: ID });
    load.loadRunSummary.mockResolvedValueOnce(self);
    load.loadHistory.mockResolvedValueOnce({ similar: [], earlierBests: {}, hasEarlierRun: false });
    load.loadBestEfforts.mockResolvedValueOnce({});
    const { client } = fakeSupabase({
      activities: { id: ID, user_id: "user-1", sport: "running", distance_m: 5000 },
    });
    const detail = await getActivityDetail(client, ID);
    expect(load.loadRunSummary).toHaveBeenCalledWith(client, "user-1", ID);
    expect(load.loadHistory).toHaveBeenCalledWith(client, "user-1", self);
    expect(detail?.comparison?.similarCount).toBe(0);
  });

  it("has no comparison for a walk", async () => {
    load.loadRunSummary.mockClear();
    const { client } = fakeSupabase({
      activities: { id: ID, user_id: "user-1", sport: "walking", distance_m: 5000 },
    });
    expect((await getActivityDetail(client, ID))?.comparison).toBeNull();
    expect(load.loadRunSummary).not.toHaveBeenCalled();
  });

  it("has no comparison for a run without distance", async () => {
    const { client } = fakeSupabase({
      activities: { id: ID, user_id: "user-1", sport: "running", distance_m: 0 },
    });
    expect((await getActivityDetail(client, ID))?.comparison).toBeNull();
  });
});

describe("getActivityDetail findings", () => {
  it("loads the stored findings, ordered by priority then rule code", async () => {
    const order = vi.fn();
    const from = vi.fn((table: string) => {
      const builder: Record<string, unknown> = {};
      for (const m of ["select", "eq"]) builder[m] = () => builder;
      builder.order = (...args: unknown[]) => {
        if (table === "findings") order(...args);
        return builder;
      };
      builder.maybeSingle = async () => ({
        data: table === "activities" ? { id: ID, name: "Run" } : null,
        error: null,
      });
      builder.then = (resolve: (v: unknown) => unknown) =>
        resolve({
          data: table === "findings" ? [{ rule_code: "H1", title: "Steady" }] : [],
          error: null,
        });
      return builder;
    });
    const detail = await getActivityDetail({ from } as never, ID);
    expect(detail?.findings).toEqual([{ rule_code: "H1", title: "Steady" }]);
    expect(order.mock.calls).toEqual([
      ["priority", { ascending: true }],
      ["rule_code", { ascending: true }],
    ]);
  });

  it("throws when the findings query fails", async () => {
    const { client } = fakeSupabase({ activities: { id: ID, name: "Run" } }, ["findings"]);
    await expect(getActivityDetail(client, ID)).rejects.toThrow("findings failed");
  });
});

describe("getActivityDetail errors", () => {
  it("throws, instead of reporting not found, when the activity query fails", async () => {
    const { client } = fakeSupabase({ activities: null }, ["activities"]);
    await expect(getActivityDetail(client, ID)).rejects.toThrow("activities failed");
  });

  it("throws when a related query fails, instead of showing empty tables", async () => {
    const { client } = fakeSupabase({ activities: { id: ID, name: "Run" } }, ["activity_splits"]);
    await expect(getActivityDetail(client, ID)).rejects.toThrow("activity_splits failed");
  });
});

describe("zonesForProfile", () => {
  it("returns null without a usable maximum heart rate", () => {
    expect(zonesForProfile(null)).toBeNull();
    expect(
      zonesForProfile({
        max_hr: null,
        birth_year: null,
        resting_hr: null,
        hr_zone_method: "watch",
        hr_zone_bounds: null,
      }),
    ).toBeNull();
  });

  it("computes five zones from the profile", () => {
    const zones = zonesForProfile({
      max_hr: 200,
      birth_year: null,
      resting_hr: null,
      hr_zone_method: "watch",
      hr_zone_bounds: null,
    });
    expect(zones).toHaveLength(5);
    expect(zones![0].label).toBe("Z1");
  });

  it("falls back to percent of max when reserve is chosen without a resting rate", () => {
    const zones = zonesForProfile({
      max_hr: 200,
      birth_year: null,
      resting_hr: null,
      hr_zone_method: "reserve",
      hr_zone_bounds: null,
    });
    expect(zones).toHaveLength(5);
  });
});
