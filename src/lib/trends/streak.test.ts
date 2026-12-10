import { describe, expect, it } from "vitest";
import { flameSize, weeklyStreak } from "./streak";

const TODAY = "2026-12-09"; // Wednesday; this week starts Monday 7 Dec

describe("weeklyStreak", () => {
  it("runs in this week and the 2 before count 3 weeks", () => {
    expect(weeklyStreak(["2026-11-24", "2026-12-01", "2026-12-08"], TODAY)).toEqual({
      weeks: 3,
      runsThisWeek: 1,
    });
  });

  it("no run this week yet counts back from last week", () => {
    expect(weeklyStreak(["2026-11-24", "2026-12-06"], TODAY)).toEqual({
      weeks: 2,
      runsThisWeek: 0,
    });
  });

  it("no run this week or last week is 0", () => {
    expect(weeklyStreak(["2026-11-24"], TODAY)).toEqual({ weeks: 0, runsThisWeek: 0 });
    expect(weeklyStreak([], TODAY)).toEqual({ weeks: 0, runsThisWeek: 0 });
  });

  it("a gap week ends the streak", () => {
    expect(weeklyStreak(["2026-11-17", "2026-12-01", "2026-12-07"], TODAY).weeks).toBe(2);
  });

  it("counts across a year boundary and past 8 weeks", () => {
    const dates = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Date.UTC(2025, 11, 22 + i * 7));
      return d.toISOString().slice(0, 10);
    });
    expect(weeklyStreak(dates, "2026-03-11").weeks).toBe(12);
  });

  it("runsThisWeek counts runs, not days, and ignores future dates", () => {
    expect(weeklyStreak(["2026-12-07", "2026-12-07", "2026-12-09"], TODAY).runsThisWeek).toBe(3);
    expect(weeklyStreak(["2026-12-10"], TODAY).runsThisWeek).toBe(0);
  });
});

describe("flameSize", () => {
  it("grows with runs this week", () => {
    expect(flameSize(0)).toBe("none");
    expect(flameSize(1)).toBe("small");
    expect(flameSize(2)).toBe("medium");
    expect(flameSize(3)).toBe("large");
    expect(flameSize(7)).toBe("large");
  });
});
