import { describe, expect, it } from "vitest";
import {
  bestOf,
  compareTo,
  describeHrChange,
  describePaceChange,
  efficiency,
  lastFive,
} from "./compare";
import { makeRun } from "./test-helpers";

describe("lastFive", () => {
  it("averages pace as total time over total distance", () => {
    const agg = lastFive([
      makeRun({ distanceM: 5000, movingS: 1800, avgHr: 150 }),
      makeRun({ distanceM: 10000, movingS: 3000, avgHr: 160 }),
    ]);
    expect(agg?.paceSPerKm).toBe(320);
    expect(agg?.count).toBe(2);
  });

  it("weights heart rate by moving time", () => {
    const agg = lastFive([
      makeRun({ movingS: 1800, avgHr: 150 }),
      makeRun({ movingS: 3000, avgHr: 160 }),
    ]);
    expect(agg?.avgHr).toBeCloseTo(156.25);
  });

  it("needs at least two runs", () => {
    expect(lastFive([makeRun()])).toBeNull();
    expect(lastFive([])).toBeNull();
  });

  it("uses only the five most recent runs", () => {
    const runs = [1, 2, 3, 4, 5, 6, 7].map((i) =>
      makeRun({ id: `r${i}`, movingS: i <= 5 ? 1800 : 9000 }),
    );
    expect(lastFive(runs)?.count).toBe(5);
    expect(lastFive(runs)?.paceSPerKm).toBe(360);
  });

  it("skips runs without heart rate for the heart-rate average", () => {
    const agg = lastFive([makeRun({ avgHr: null }), makeRun({ avgHr: 150 })]);
    expect(agg?.avgHr).toBe(150);
    expect(lastFive([makeRun({ avgHr: null }), makeRun({ avgHr: null })])?.avgHr).toBeNull();
  });

  it("averages running share over run/walk runs only", () => {
    const rw = (share: number) =>
      makeRun({ isRunWalk: true, running: { paceSPerKm: 330, sharePercent: share, avgHr: 170 } });
    expect(lastFive([rw(40), rw(50), makeRun()])?.runningSharePercent).toBe(45);
    expect(lastFive([makeRun(), makeRun()])?.runningSharePercent).toBeNull();
  });
});

describe("bestOf", () => {
  it("picks the fastest pace and ignores runs without one", () => {
    const fast = makeRun({ id: "fast", movingS: 1700 });
    expect(bestOf([makeRun(), fast, makeRun({ id: "zero", distanceM: 0 })])?.id).toBe("fast");
    expect(bestOf([])).toBeNull();
  });
});

describe("describePaceChange", () => {
  it("calls a change under 2 percent normal variation", () => {
    expect(describePaceChange(360, 365)).toBe("within normal variation");
  });

  it("calls exactly 2 percent normal variation", () => {
    expect(describePaceChange(367.2, 360)).toBe("within normal variation");
  });

  it("names a faster or slower change with one decimal", () => {
    expect(describePaceChange(350, 360)).toBe("2.8% faster");
    expect(describePaceChange(370, 360)).toBe("2.8% slower");
  });
});

describe("describeHrChange", () => {
  it("calls 3 bpm or less normal variation", () => {
    expect(describeHrChange(153, 150)).toBe("within normal variation");
  });

  it("names a bigger change in whole bpm", () => {
    expect(describeHrChange(154, 150)).toBe("4 bpm higher");
    expect(describeHrChange(146, 150)).toBe("4 bpm lower");
  });
});

describe("efficiency", () => {
  it("is metres per heartbeat", () => {
    expect(efficiency(5000, 1800, 150)).toBeCloseTo(5000 / (150 * 30));
  });

  it("is null without heart rate or time", () => {
    expect(efficiency(5000, 1800, null)).toBeNull();
    expect(efficiency(5000, 0, 150)).toBeNull();
  });
});

describe("compareTo", () => {
  const metrics = (rows: { metric: string }[]) => rows.map((r) => r.metric);

  it("compares time, pace, heart rate, efficiency and cadence on a continuous run", () => {
    const rows = compareTo(makeRun({ movingS: 1750 }), makeRun());
    expect(metrics(rows)).toEqual(["pace", "time", "heartRate", "efficiency", "cadence"]);
    expect(rows.find((r) => r.metric === "pace")?.text).toBe("2.8% faster");
  });

  it("adds running pace, share and heart rate on a run/walk run", () => {
    const running = { paceSPerKm: 330, sharePercent: 50, avgHr: 170 };
    const rows = compareTo(
      makeRun({ isRunWalk: true, running }),
      makeRun({ isRunWalk: true, running }),
    );
    expect(metrics(rows)).toEqual(
      expect.arrayContaining(["runningPace", "runningShare", "runningHr"]),
    );
  });

  it("says not recorded, never NaN, when a metric is missing", () => {
    const rows = compareTo(makeRun(), makeRun({ avgHr: null, avgCadenceSpm: null }));
    const hr = rows.find((r) => r.metric === "heartRate");
    expect(hr?.text).toBe("not recorded");
    expect(rows.map((r) => r.text).join(" ")).not.toMatch(/NaN/);
  });

  it("compares against a last-five aggregate", () => {
    const agg = lastFive([makeRun(), makeRun()])!;
    const rows = compareTo(makeRun({ movingS: 1750 }), agg);
    expect(rows.find((r) => r.metric === "pace")?.text).toBe("2.8% faster");
    expect(metrics(rows)).not.toContain("time");
  });
});
