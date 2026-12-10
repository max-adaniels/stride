import { describe, expect, it } from "vitest";
import { buildDashboard } from "./dashboard";
import { runOn } from "./test-helpers";

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02"; // Wednesday; this week starts Monday 30 Nov

describe("buildDashboard", () => {
  it("gives this week and last week", () => {
    const d = buildDashboard(
      [runOn("2026-11-24", { distanceM: 4000 }), runOn("2026-12-01"), runOn("2026-12-02")],
      { today: TODAY, timeZone: TZ },
    );
    expect(d.thisWeek).toMatchObject({
      start: "2026-11-30",
      runs: 2,
      distanceM: 10000,
      partial: true,
    });
    expect(d.lastWeek).toMatchObject({ start: "2026-11-23", runs: 1, distanceM: 4000 });
  });

  it("gives 8 weeks, oldest first, ending with this week", () => {
    const d = buildDashboard([], { today: TODAY, timeZone: TZ });
    expect(d.weeks).toHaveLength(8);
    expect(d.weeks[0].start).toBe("2026-10-12");
    expect(d.weeks[7].start).toBe("2026-11-30");
  });

  it("gives a weekly streak from all run dates when given", () => {
    const d = buildDashboard([runOn("2026-12-01")], {
      today: TODAY,
      timeZone: TZ,
      runDates: ["2026-11-10", "2026-11-17", "2026-11-24", "2026-12-01", "2026-12-02"],
    });
    expect(d.streak).toEqual({ weeks: 4, runsThisWeek: 2 });
  });

  it("falls back to the runs it was given for the streak", () => {
    const runs = ["2026-11-24", "2026-12-01"].map((x) => runOn(x));
    expect(buildDashboard(runs, { today: TODAY, timeZone: TZ }).streak).toEqual({
      weeks: 2,
      runsThisWeek: 1,
    });
  });

  it("counts rest days from the last run", () => {
    const runs = ["2026-11-28", "2026-11-29", "2026-11-30"].map((x) => runOn(x));
    expect(buildDashboard(runs, { today: TODAY, timeZone: TZ }).restDays).toBe(2);
    const same = [runOn("2026-12-02"), runOn("2026-12-02", { startedAt: "2026-12-02T15:00:00Z" })];
    expect(buildDashboard(same, { today: TODAY, timeZone: TZ }).restDays).toBe(0);
  });

  it("counts rest days from a last run older than the 8 weeks it was given", () => {
    const d = buildDashboard([], {
      today: TODAY,
      timeZone: TZ,
      lastRunAt: "2026-09-23T05:00:00Z",
    });
    expect(d.restDays).toBe(70);
    expect(d.streak.weeks).toBe(0);
  });

  it("has no rest days without runs", () => {
    const d = buildDashboard([], { today: TODAY, timeZone: TZ });
    expect(d.restDays).toBeNull();
    expect(d.streak).toEqual({ weeks: 0, runsThisWeek: 0 });
  });
});
