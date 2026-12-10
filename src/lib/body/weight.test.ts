import { describe, expect, it } from "vitest";
import type { BodyEntry } from "./types";
import { restingHrSuggestion, sevenDayAverage, weeklyMeanWeight, weightSeries } from "./weight";

const e = (measuredOn: string, weightKg: number, restingHr: number | null = null): BodyEntry => ({
  id: measuredOn,
  measuredOn,
  weightKg,
  bodyFatPct: null,
  restingHr,
  note: null,
});

describe("sevenDayAverage", () => {
  it("averages each date with entries in the 6 days before", () => {
    // Order of input does not matter.
    const out = sevenDayAverage([e("2026-12-08", 74), e("2026-12-01", 70), e("2026-12-03", 72)]);
    expect(out).toEqual([
      { date: "2026-12-01", average: 70 },
      { date: "2026-12-03", average: 71 },
      { date: "2026-12-08", average: 73 },
    ]);
  });
});

describe("weightSeries", () => {
  const entries = [
    e("2026-09-01", 80),
    e("2026-11-02", 72),
    e("2026-12-03", 73.5),
    e("2026-12-08", 74),
  ];

  it("keeps only entries from range.from, with latest and change", () => {
    const s = weightSeries(entries, { key: "4w", from: "2026-11-02" });
    expect(s.rows.map((r) => r.date)).toEqual(["2026-11-02", "2026-12-03", "2026-12-08"]);
    expect(s.latest).toBe(74);
    expect(s.change).toBe(2);
    // The 8 Dec average includes 3 Dec (within the 7 days).
    expect(s.rows[2]).toEqual({ date: "2026-12-08", weight: 74, average: 73.8 });
  });

  it("'all' keeps everything", () => {
    expect(weightSeries(entries, { key: "all", from: null }).rows).toHaveLength(4);
  });

  it("change is null with fewer than 2 entries in range", () => {
    const s = weightSeries(entries, { key: "4w", from: "2026-12-05" });
    expect(s.latest).toBe(74);
    expect(s.change).toBeNull();
    expect(weightSeries([], { key: "all", from: null })).toEqual({
      rows: [],
      latest: null,
      change: null,
    });
  });
});

describe("weeklyMeanWeight", () => {
  it("gives the plain mean per Monday week and null for weeks without entries", () => {
    const out = weeklyMeanWeight(
      [e("2026-11-30", 72), e("2026-12-06", 73), e("2026-12-08", 74)],
      ["2026-11-23", "2026-11-30", "2026-12-07"],
    );
    expect(out).toEqual([null, 72.5, 74]);
  });
});

describe("restingHrSuggestion", () => {
  it("suggests the newest reading when it differs from the current value", () => {
    expect(restingHrSuggestion([e("2026-12-01", 70, 55), e("2026-12-08", 70, 52)], 55)).toEqual({
      entryId: "2026-12-08",
      value: 52,
    });
  });

  it("is null when the newest reading equals the current value", () => {
    expect(restingHrSuggestion([e("2026-12-08", 70, 52)], 52)).toBeNull();
  });

  it("suggests a reading when Settings has none", () => {
    expect(restingHrSuggestion([e("2026-12-08", 70, 52)], null)).toEqual({
      entryId: "2026-12-08",
      value: 52,
    });
  });

  it("skips newer entries without a reading", () => {
    expect(restingHrSuggestion([e("2026-12-09", 70), e("2026-12-08", 70, 50)], 55)).toEqual({
      entryId: "2026-12-08",
      value: 50,
    });
    expect(restingHrSuggestion([e("2026-12-09", 70)], 55)).toBeNull();
  });
});
