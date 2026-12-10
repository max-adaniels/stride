// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRun } from "./test-helpers";
import type { RunSummary } from "./types";

const load = vi.hoisted(() => ({
  loadRunSummary: vi.fn(),
  loadHistory: vi.fn(),
  loadRecentRuns: vi.fn(),
  loadSplits: vi.fn(),
}));
vi.mock("./load", () => load);

import { loadComparePage } from "./compare-page";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const db = {} as never;
const runA = makeRun({ id: A, name: "Run one", startedAt: "2026-12-01T07:00:00Z", movingS: 1750 });
const runB = makeRun({ id: B, name: "Run two" });
const runs: Record<string, RunSummary> = { [A]: runA, [B]: runB };

beforeEach(() => {
  load.loadRunSummary
    .mockReset()
    .mockImplementation(async (_db, _u, id: string) => runs[id] ?? null);
  load.loadHistory
    .mockReset()
    .mockResolvedValue({ similar: [runB], earlierBests: {}, hasEarlierRun: true });
  load.loadRecentRuns.mockReset().mockResolvedValue([runA, runB]);
  load.loadSplits.mockReset().mockResolvedValue([{ km: 1, paceSPerKm: 360 }]);
});

describe("loadComparePage", () => {
  it("with nothing picked, offers the 50 most recent runs", async () => {
    const page = await loadComparePage(db, "user-1", undefined, undefined);
    expect(page).toMatchObject({ state: "none", a: null, b: null, error: null });
    expect(page.recent).toEqual([runA, runB]);
    expect(load.loadRecentRuns).toHaveBeenCalledWith(db, "user-1", 50);
  });

  it("with one run picked, suggests its similar runs, most recent first, at most 10", async () => {
    const similar = Array.from({ length: 12 }, (_, i) => makeRun({ id: `s${i}` }));
    load.loadHistory.mockResolvedValueOnce({ similar, earlierBests: {}, hasEarlierRun: true });
    const page = await loadComparePage(db, "user-1", A, undefined);
    expect(page.state).toBe("one");
    expect(page.a).toBe(runA);
    expect(page.suggestions.map((r) => r.id)).toEqual(similar.slice(0, 10).map((r) => r.id));
    expect(load.loadHistory).toHaveBeenCalledWith(db, "user-1", runA);
  });

  it("with both picked, compares A against B with a summary sentence", async () => {
    const page = await loadComparePage(db, "user-1", A, B);
    expect(page.state).toBe("both");
    expect(page.rows.map((r) => r.metric)).toEqual([
      "pace",
      "time",
      "heartRate",
      "efficiency",
      "cadence",
    ]);
    expect(page.summary).toBe("Run A was 2.8% faster than run B.");
    expect(page.splitsA).toEqual([{ km: 1, paceSPerKm: 360 }]);
    expect(page.differentSport).toBe(false);
  });

  it("says a small difference is normal variation", async () => {
    runs[B] = makeRun({ id: B, movingS: 1760 });
    const page = await loadComparePage(db, "user-1", A, B);
    expect(page.summary).toBe("The difference is within normal variation.");
    runs[B] = runB;
  });

  it("adds running rows only when both runs are run/walk", async () => {
    const running = { paceSPerKm: 330, sharePercent: 60, avgHr: 165 };
    runs[A] = { ...runA, isRunWalk: true, running };
    const mixed = await loadComparePage(db, "user-1", A, B);
    expect(mixed.rows.map((r) => r.metric)).not.toContain("runningPace");
    runs[B] = { ...runB, isRunWalk: true, running };
    const both = await loadComparePage(db, "user-1", A, B);
    expect(both.rows.map((r) => r.metric)).toEqual(
      expect.arrayContaining(["runningPace", "runningShare", "runningHr"]),
    );
    runs[A] = runA;
    runs[B] = runB;
  });

  it("flags different sports", async () => {
    runs[B] = makeRun({ id: B, sport: "walking" });
    expect((await loadComparePage(db, "user-1", A, B)).differentSport).toBe(true);
    runs[B] = runB;
  });

  it("has no summary sentence when either pace is missing", async () => {
    runs[B] = makeRun({ id: B, distanceM: 0 });
    const page = await loadComparePage(db, "user-1", A, B);
    expect(page.summary).toBe("");
    runs[B] = runB;
  });

  it.each([
    ["unknown", "33333333-3333-4333-8333-333333333333"],
    ["not a uuid", "../etc"],
  ])("reports a second run that is %s as not found, keeping run A", async (_why, b) => {
    const page = await loadComparePage(db, "user-1", A, b);
    expect(page).toMatchObject({ state: "one", a: runA, b: null, error: "not_found" });
    expect(page.recent).toEqual([runA, runB]);
  });

  it("reports an unknown first run as not found", async () => {
    const page = await loadComparePage(db, "user-1", "nope", B);
    expect(page).toMatchObject({ state: "none", a: null, error: "not_found" });
    expect(load.loadRunSummary).not.toHaveBeenCalled();
  });

  it("asks for two different runs when both are the same", async () => {
    const page = await loadComparePage(db, "user-1", A, A);
    expect(page).toMatchObject({ state: "one", a: runA, b: null, error: "same_run" });
  });

  it("reads only the signed-in user's runs", async () => {
    await loadComparePage(db, "user-1", A, B);
    for (const call of load.loadRunSummary.mock.calls) expect(call[1]).toBe("user-1");
    for (const call of load.loadSplits.mock.calls) expect(call[1]).toBe("user-1");
  });
});
