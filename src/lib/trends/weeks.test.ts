import { describe, expect, it } from "vitest";
import { makeTrendRun, runOn } from "./test-helpers";
import {
  addDays,
  buildBuckets,
  daysBetween,
  localDate,
  monthStart,
  runEfficiency,
  weekStart,
} from "./weeks";

const TZ = "Africa/Johannesburg";

describe("dates", () => {
  it("reads the local date in the owner's time zone", () => {
    // 22:30 UTC on Sunday is 00:30 on Monday in Johannesburg.
    expect(localDate("2026-11-08T22:30:00Z", TZ)).toBe("2026-11-09");
    expect(localDate("2026-11-08T21:30:00Z", TZ)).toBe("2026-11-08");
  });

  it("finds the Monday of a week", () => {
    expect(weekStart("2026-11-02")).toBe("2026-11-02"); // Monday
    expect(weekStart("2026-11-08")).toBe("2026-11-02"); // Sunday
    expect(weekStart("2026-11-04")).toBe("2026-11-02");
  });

  it("finds the first of a month", () => {
    expect(monthStart("2026-11-30")).toBe("2026-11-01");
  });

  it("adds and counts days across month ends", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2026-12-01", -1)).toBe("2026-11-30");
    expect(daysBetween("2026-11-28", "2026-12-02")).toBe(4);
  });
});

describe("runEfficiency", () => {
  it("is metres per heartbeat from whole-run pace and heart rate", () => {
    // 5000 m in 1800 s is 166.7 m/min; at 150 bpm that is 1.111 m per beat.
    expect(runEfficiency(makeTrendRun())).toBeCloseTo(1.111, 3);
  });

  it("uses running stretches for a run/walk run", () => {
    const run = makeTrendRun({ isRunWalk: true, running: { paceSPerKm: 400, avgHr: 160 } });
    // 400 s/km is 150 m/min; at 160 bpm that is 0.9375.
    expect(runEfficiency(run)).toBeCloseTo(0.9375, 4);
  });

  it("is null without heart rate or distance", () => {
    expect(runEfficiency(makeTrendRun({ avgHr: null }))).toBeNull();
    expect(runEfficiency(makeTrendRun({ distanceM: 0 }))).toBeNull();
    expect(
      runEfficiency(makeTrendRun({ isRunWalk: true, running: { paceSPerKm: 400, avgHr: null } })),
    ).toBeNull();
  });
});

describe("buildBuckets", () => {
  const opts = { unit: "week" as const, timeZone: TZ, today: "2026-11-20" };

  it("makes one bucket per week, empty weeks included", () => {
    const runs = [runOn("2026-11-03"), runOn("2026-11-17")];
    const b = buildBuckets(runs, { ...opts, from: "2026-11-02", to: "2026-11-16" });
    expect(b.map((x) => x.start)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(b.map((x) => x.runs)).toEqual([1, 0, 1]);
    expect(b[1]).toMatchObject({ distanceM: 0, movingS: 0, paceSPerKm: null, avgHr: null });
    expect(b[1].zoneSeconds).toEqual([0, 0, 0, 0, 0]);
  });

  it("puts a late Sunday-night run in that week", () => {
    const run = makeTrendRun({ startedAt: "2026-11-08T21:30:00Z" }); // 23:30 Sunday local
    const b = buildBuckets([run], { ...opts, from: "2026-11-02", to: "2026-11-09" });
    expect(b.map((x) => x.runs)).toEqual([1, 0]);
  });

  it("sums distance and time, pace from totals, heart rate weighted by time", () => {
    const runs = [
      runOn("2026-11-03", { distanceM: 5000, movingS: 1800, avgHr: 150 }),
      runOn("2026-11-05", { distanceM: 10000, movingS: 3600, avgHr: 141 }),
      runOn("2026-11-06", { distanceM: 3000, movingS: 1200, avgHr: null }),
    ];
    const [w] = buildBuckets(runs, { ...opts, from: "2026-11-02", to: "2026-11-02" });
    expect(w.runs).toBe(3);
    expect(w.distanceM).toBe(18000);
    expect(w.movingS).toBe(6600);
    expect(w.paceSPerKm).toBeCloseTo(366.67, 2);
    expect(w.avgHr).toBeCloseTo(144, 5); // (150*1800 + 141*3600) / 5400
    expect(w.zoneSeconds).toEqual([1800, 1800, 900, 900, 0]);
  });

  it("averages efficiency over runs that have one", () => {
    const runs = [runOn("2026-11-03"), runOn("2026-11-04", { avgHr: null })];
    const [w] = buildBuckets(runs, { ...opts, from: "2026-11-02", to: "2026-11-02" });
    expect(w.efficiency).toBeCloseTo(1.111, 3);
  });

  it("marks the bucket holding today as partial", () => {
    const b = buildBuckets([], { ...opts, from: "2026-11-09", to: "2026-11-16" });
    expect(b.map((x) => x.partial)).toEqual([false, true]);
  });

  it("makes monthly buckets", () => {
    const runs = [runOn("2026-10-30"), runOn("2026-12-01")];
    const b = buildBuckets(runs, {
      ...opts,
      unit: "month",
      from: "2026-10-01",
      to: "2026-12-01",
      today: "2026-12-05",
    });
    expect(b.map((x) => [x.start, x.runs, x.partial])).toEqual([
      ["2026-10-01", 1, false],
      ["2026-11-01", 0, false],
      ["2026-12-01", 1, true],
    ]);
  });

  it("leaves out runs outside the buckets", () => {
    const b = buildBuckets([runOn("2026-10-01"), runOn("2026-12-30")], {
      ...opts,
      from: "2026-11-02",
      to: "2026-11-02",
    });
    expect(b[0].runs).toBe(0);
  });
});
