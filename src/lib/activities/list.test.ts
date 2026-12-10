import { describe, expect, it, vi } from "vitest";
import { listActivities } from "./list";

function fakeSupabase(result: { data: unknown[] | null; error: { message: string } | null }) {
  const calls: Record<string, unknown[][]> = {};
  const builder: Record<string, unknown> = {};
  for (const m of ["select", "order", "limit", "or", "gte", "lt", "lte", "eq", "in"]) {
    builder[m] = vi.fn((...args: unknown[]) => {
      (calls[m] ??= []).push(args);
      return builder;
    });
  }
  builder.then = (resolve: (v: unknown) => unknown) => resolve(result);
  return { client: { from: vi.fn(() => builder) } as never, calls };
}

const row = (i: number) => ({ id: `id${i}`, name: `Run ${i}` });

describe("listActivities", () => {
  it("never selects streams and asks for limit + 1 rows", async () => {
    const { client, calls } = fakeSupabase({ data: [row(1)], error: null });
    await listActivities(client, { limit: 30 });
    expect(String(calls.select[0][0])).not.toContain("stream");
    expect(calls.limit[0][0]).toBe(31);
  });

  it("reports hasMore and trims the extra row", async () => {
    const { client } = fakeSupabase({
      data: Array.from({ length: 31 }, (_, i) => row(i)),
      error: null,
    });
    const out = await listActivities(client, { limit: 30 });
    expect(out.rows).toHaveLength(30);
    expect(out.hasMore).toBe(true);
  });

  it("applies filters", async () => {
    const { client, calls } = fakeSupabase({ data: [], error: null });
    await listActivities(client, {
      limit: 30,
      q: "park",
      from: "2026-11-01",
      to: "2026-11-30",
      runType: "easy",
      minKm: 5,
      maxKm: 10,
      source: "file",
    });
    expect(String(calls.or[0][0])).toContain("name.ilike.%park%");
    expect(calls.gte).toContainEqual(["started_at", "2026-10-31T22:00:00.000Z"]);
    expect(calls.lt).toContainEqual(["started_at", "2026-11-30T22:00:00.000Z"]);
    expect(calls.eq).toContainEqual(["run_type", "easy"]);
    expect(calls.gte).toContainEqual(["distance_m", 5000]);
    expect(calls.lte).toContainEqual(["distance_m", 10000]);
    expect(calls.in).toContainEqual(["source", ["fit", "gpx", "tcx"]]);
  });

  it("treats From and To as days in the owner's time zone", async () => {
    const { client, calls } = fakeSupabase({ data: [], error: null });
    await listActivities(client, { limit: 30, from: "2026-11-08", to: "2026-11-08" }, "UTC");
    expect(calls.gte).toContainEqual(["started_at", "2026-11-08T00:00:00.000Z"]);
    expect(calls.lt).toContainEqual(["started_at", "2026-11-09T00:00:00.000Z"]);
  });

  it("returns an error message instead of throwing", async () => {
    const { client } = fakeSupabase({ data: null, error: { message: "boom" } });
    const out = await listActivities(client, { limit: 30 });
    expect(out).toEqual({ rows: [], hasMore: false, error: "boom" });
  });
});
