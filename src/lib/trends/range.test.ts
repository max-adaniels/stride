import { describe, expect, it } from "vitest";
import { buildTrends, parseRange } from "./range";
import { runOn } from "./test-helpers";

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02"; // this week starts Monday 30 Nov

describe("parseRange", () => {
  it("starts each range on a Monday: that many complete weeks plus this week", () => {
    expect(parseRange("4w", TODAY)).toEqual({ key: "4w", from: "2026-11-02" });
    expect(parseRange("12w", TODAY)).toEqual({ key: "12w", from: "2026-09-07" });
    expect(parseRange("1y", TODAY)).toEqual({ key: "1y", from: "2025-12-01" });
    expect(parseRange("all", TODAY)).toEqual({ key: "all", from: null });
  });

  it("defaults to 12 weeks for anything else", () => {
    expect(parseRange(undefined, TODAY).key).toBe("12w");
    expect(parseRange("nonsense", TODAY).key).toBe("12w");
  });
});

describe("buildTrends", () => {
  it("gives period coaching on the 4-week range once there is enough history", () => {
    const runs = [
      "2026-10-05",
      "2026-10-26",
      "2026-11-03",
      "2026-11-10",
      "2026-11-17",
      "2026-11-24",
    ].map((d) => runOn(d));
    const t = buildTrends(runs, parseRange("4w", TODAY), { today: TODAY, timeZone: TZ });
    expect(t.period.completeWeeks).toBe(4);
    expect(t.period.needWeeks).toBeNull();
    expect(t.buckets).toHaveLength(5);
  });

  it("does not pad the charts with weeks before the first run", () => {
    const t = buildTrends([runOn("2026-11-18")], parseRange("1y", TODAY), {
      today: TODAY,
      timeZone: TZ,
    });
    expect(t.buckets[0].start).toBe("2026-11-16");
  });

  it("has no buckets with no runs, whatever the range", () => {
    const t = buildTrends([], parseRange("12w", TODAY), { today: TODAY, timeZone: TZ });
    expect(t.buckets).toEqual([]);
  });

  it("makes weekly buckets from the first run's week to this week", () => {
    const t = buildTrends([runOn("2026-11-10")], parseRange("4w", TODAY), {
      today: TODAY,
      timeZone: TZ,
    });
    expect(t.unit).toBe("week");
    expect(t.buckets.map((b) => b.start)).toEqual([
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
    expect(t.period.needWeeks).toBe(1);
  });

  it("starts 'all' at the first run's week", () => {
    const t = buildTrends([runOn("2026-11-18"), runOn("2026-11-25")], parseRange("all", TODAY), {
      today: TODAY,
      timeZone: TZ,
    });
    expect(t.buckets[0].start).toBe("2026-11-16");
  });

  it("switches to months when 'all' spans more than 53 weeks", () => {
    const t = buildTrends([runOn("2025-10-15"), runOn("2026-12-01")], parseRange("all", TODAY), {
      today: TODAY,
      timeZone: TZ,
    });
    expect(t.unit).toBe("month");
    expect(t.buckets[0].start).toBe("2025-10-01");
    expect(t.buckets.at(-1)?.start).toBe("2026-12-01");
  });

  it("has no buckets for 'all' with no runs", () => {
    const t = buildTrends([], parseRange("all", TODAY), { today: TODAY, timeZone: TZ });
    expect(t.buckets).toEqual([]);
    expect(t.period.needWeeks).toBe(4);
  });
});
