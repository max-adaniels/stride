import { describe, expect, it } from "vitest";
import { assessPeriod } from "./period";
import { runOn } from "./test-helpers";
import { addDays } from "./weeks";
import type { PeriodCode, TrendRun } from "./types";

const TZ = "Africa/Johannesburg";
// Monday 2026-11-30 is the current week, so the last complete week starts 2026-11-23.
const TODAY = "2026-12-02";
const opts = (from: string) => ({ from, today: TODAY, timeZone: TZ });

/** Runs on the given weekday offsets (0 = Monday) of each week starting at `firstMonday`. */
function weekly(
  firstMonday: string,
  weeks: number,
  days: number[],
  over: (week: number) => Partial<TrendRun> = () => ({}),
): TrendRun[] {
  const out: TrendRun[] = [];
  for (let w = 0; w < weeks; w++) {
    for (const d of days) out.push(runOn(addDays(firstMonday, w * 7 + d), over(w)));
  }
  return out;
}

const find = (r: ReturnType<typeof assessPeriod>, code: PeriodCode) =>
  r.findings.filter((f) => f.code === code);
const reason = (r: ReturnType<typeof assessPeriod>, area: string) =>
  r.notAssessed.find((n) => n.area === area)?.reason;

describe("minimum weeks", () => {
  it("needs 4 complete weeks from the first run", () => {
    const runs = weekly("2026-11-09", 3, [0, 2]);
    const r = assessPeriod(runs, opts("2026-09-07"));
    expect(r.completeWeeks).toBe(3);
    expect(r.needWeeks).toBe(1);
    expect(r.findings).toEqual([]);
  });

  it("counts nothing for runs only in the current week", () => {
    const r = assessPeriod([runOn("2026-12-01")], opts("2026-11-02"));
    expect(r.completeWeeks).toBe(0);
    expect(r.needWeeks).toBe(4);
  });

  it("counts from the range start when the first run is earlier", () => {
    const runs = weekly("2026-08-03", 17, [0, 2, 4]);
    const r = assessPeriod(runs, opts("2026-11-02"));
    expect(r.completeWeeks).toBe(4);
    expect(r.needWeeks).toBeNull();
  });

  it("with no runs needs all 4 weeks", () => {
    expect(assessPeriod([], opts("2026-11-02")).needWeeks).toBe(4);
  });
});

describe("T1 consistency", () => {
  it("Problem under 2 runs a week", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [1]), opts("2026-11-02"));
    expect(find(r, "T1").map((f) => f.kind)).toEqual(["problem"]);
    expect(find(r, "T1")[0].evidence).toMatchObject({ runsPerWeek: 1, weeks: 4 });
  });

  it("OK at 2 runs a week", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [1, 4]), opts("2026-11-02"));
    expect(find(r, "T1").map((f) => f.kind)).toEqual(["ok"]);
  });

  it("Strength at 3 or more runs a week", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 2, 4]), opts("2026-11-02"));
    expect(find(r, "T1").map((f) => f.kind)).toEqual(["strength"]);
  });

  it("Watch for a gap over 7 days between runs", () => {
    const runs = [
      ...weekly("2026-11-02", 1, [0, 2, 4]),
      // Friday 6 Nov, then nothing until Monday 16 Nov: 10 days.
      ...weekly("2026-11-16", 2, [0, 2, 4]),
    ];
    const r = assessPeriod(runs, opts("2026-11-02"));
    const gap = find(r, "T1").find((f) => f.kind === "watch");
    expect(gap?.evidence).toMatchObject({ longestGapDays: 10 });
  });

  it("Watch when there has been no run since a date before the end of last week", () => {
    // Last run Friday 6 Nov; last week ends Sunday 29 Nov: 23 days.
    const r = assessPeriod(weekly("2026-10-26", 2, [0, 2, 4]), opts("2026-10-26"));
    const gap = find(r, "T1").find((f) => f.kind === "watch");
    expect(gap?.evidence).toMatchObject({ longestGapDays: 23 });
    expect(gap?.explanation).toMatch(/since 6 Nov/);
  });

  it("compares the unrounded average and never shows it rounded up past a threshold", () => {
    // 39 runs over 20 complete weeks is 1.95 a week: still under 2.
    const runs = weekly("2026-07-13", 20, [1, 4]).slice(1);
    const [f] = find(assessPeriod(runs, opts("2026-07-13")), "T1");
    expect(f.kind).toBe("problem");
    expect(f.evidence.runsPerWeek).toBe(1.9);
  });

  it("no gap Watch at exactly 7 days", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [2]), opts("2026-11-02"));
    expect(find(r, "T1").some((f) => f.kind === "watch")).toBe(false);
  });
});

describe("T2 volume ramp", () => {
  const ramp = (lastKm: number) =>
    weekly("2026-10-26", 5, [0, 2, 4], (w) => ({
      distanceM: w === 4 ? (lastKm * 1000) / 3 : 3333.33,
    }));
  // The 4 weeks before the last average 10 km (3 runs of 3.333 km).

  it("Problem over 30 percent", () => {
    const r = assessPeriod(ramp(13.5), opts("2026-10-26"));
    expect(find(r, "T2")[0].kind).toBe("problem");
    expect(find(r, "T2")[0].evidence.changePercent).toBe(35);
  });

  it("Watch over 20 percent", () => {
    expect(find(assessPeriod(ramp(12.5), opts("2026-10-26")), "T2")[0].kind).toBe("watch");
  });

  it("Strength within 10 percent either way", () => {
    expect(find(assessPeriod(ramp(10.5), opts("2026-10-26")), "T2")[0].kind).toBe("strength");
    expect(find(assessPeriod(ramp(9.2), opts("2026-10-26")), "T2")[0].kind).toBe("strength");
  });

  it("OK between 10 and 20 percent, and for a lighter week", () => {
    expect(find(assessPeriod(ramp(11.5), opts("2026-10-26")), "T2")[0].kind).toBe("ok");
    expect(find(assessPeriod(ramp(6), opts("2026-10-26")), "T2")[0].kind).toBe("ok");
  });

  it("not assessed with fewer than 5 complete weeks", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 2, 4]), opts("2026-11-02"));
    expect(find(r, "T2")).toEqual([]);
    expect(reason(r, "weekly distance")).toMatch(/5 complete weeks/);
  });
});

describe("T3 intensity balance", () => {
  const zones = (easy: number) => () => ({ zoneSeconds: [easy, 0, 100 - easy, 0, 0] });

  it("Problem under 70 percent in zones 1 and 2", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 3], zones(60)), opts("2026-11-02"));
    expect(find(r, "T3")[0]).toMatchObject({ kind: "problem", evidence: { easyPercent: 60 } });
    // Walk breaks count too, so this is session time, not running time.
    expect(find(r, "T3")[0].explanation).toMatch(/60% of your session time/);
  });

  it("OK from 70 to under 75 percent", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 3], zones(72)), opts("2026-11-02"));
    expect(find(r, "T3")[0].kind).toBe("ok");
  });

  it("Strength at 75 percent or more", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 3], zones(75)), opts("2026-11-02"));
    expect(find(r, "T3")[0].kind).toBe("strength");
  });

  it("not assessed with fewer than 3 runs with zone data", () => {
    const runs = weekly("2026-11-02", 4, [0, 3], (w) => (w < 3 ? { zoneSeconds: null } : {}));
    const r = assessPeriod(runs, opts("2026-11-02"));
    expect(find(r, "T3")).toEqual([]);
    expect(reason(r, "easy/hard balance")).toMatch(/2 of 3/);
  });
});

describe("T4 efficiency trend", () => {
  // Earlier 4 weeks at 150 bpm, later 4 weeks at the given heart rate, same pace.
  const trend = (laterHr: number) =>
    weekly("2026-10-05", 8, [0, 3], (w) => ({ avgHr: w < 4 ? 150 : laterHr }));

  it("Strength when efficiency improves over 2 percent", () => {
    const r = assessPeriod(trend(145), opts("2026-10-05"));
    expect(find(r, "T4")[0]).toMatchObject({ kind: "strength", evidence: { changePercent: 3.4 } });
  });

  it("OK when flat", () => {
    expect(find(assessPeriod(trend(149), opts("2026-10-05")), "T4")[0].kind).toBe("ok");
  });

  it("Watch when it worsens over 2 percent", () => {
    expect(find(assessPeriod(trend(156), opts("2026-10-05")), "T4")[0].kind).toBe("watch");
  });

  it("uses only the latest 8 complete weeks", () => {
    const runs = [...weekly("2026-08-03", 8, [0], () => ({ avgHr: 200 })), ...trend(149)];
    expect(find(assessPeriod(runs, opts("2026-08-03")), "T4")[0].kind).toBe("ok");
  });

  it("not assessed under 8 complete weeks", () => {
    const r = assessPeriod(weekly("2026-11-02", 4, [0, 3]), opts("2026-11-02"));
    expect(find(r, "T4")).toEqual([]);
    expect(reason(r, "efficiency")).toMatch(/8 complete weeks/);
  });

  it("not assessed with under 2 heart-rate runs in a half", () => {
    const runs = weekly("2026-10-05", 8, [0], (w) => ({
      avgHr: w === 0 ? 150 : w < 4 ? null : 150,
    }));
    const r = assessPeriod(runs, opts("2026-10-05"));
    expect(find(r, "T4")).toEqual([]);
    expect(reason(r, "efficiency")).toMatch(/2 runs with heart rate/);
  });
});

describe("T5 rest", () => {
  it("Watch for 5 or more days in a row with a run", () => {
    const runs = [...weekly("2026-11-02", 4, [0, 3]), ...weekly("2026-11-23", 1, [0, 1, 2, 3, 4])];
    const r = assessPeriod(runs, opts("2026-11-02"));
    expect(find(r, "T5")[0]).toMatchObject({ kind: "watch", evidence: { daysInARow: 5 } });
  });

  it("counts a streak that runs into the current week", () => {
    const runs = [
      ...weekly("2026-11-02", 4, [0, 3]),
      runOn("2026-11-28"),
      runOn("2026-11-29"),
      runOn("2026-11-30"),
      runOn("2026-12-01"),
      runOn("2026-12-02"),
    ];
    expect(find(assessPeriod(runs, opts("2026-11-02")), "T5")[0].evidence.daysInARow).toBe(5);
  });

  it("is silent under 5 days in a row, and two runs on one day count once", () => {
    const runs = [
      ...weekly("2026-11-02", 4, [0, 1, 2, 3]),
      runOn("2026-11-05", { startedAt: "2026-11-05T15:00:00Z" }),
    ];
    expect(find(assessPeriod(runs, opts("2026-11-02")), "T5")).toEqual([]);
  });
});

it("sorts findings by priority", () => {
  const r = assessPeriod(weekly("2026-10-26", 5, [0, 1, 2, 3, 4]), opts("2026-10-26"));
  const p = r.findings.map((f) => f.priority);
  expect(p).toEqual([...p].sort((a, b) => a - b));
});
