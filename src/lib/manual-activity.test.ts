// @vitest-environment node
import { describe, expect, it } from "vitest";
import { manualRunSchema, parseDuration, toActivityRow, zonedToUtcIso } from "./manual-activity";

const TZ = "Africa/Johannesburg";
const NOW = new Date("2026-11-07T12:00:00Z");
const valid = { date: "2026-11-07", time: "06:30", distanceKm: "5", duration: "25:00" };
const parse = (o: Record<string, unknown>) =>
  manualRunSchema(TZ, NOW).safeParse({ ...valid, ...o });
const fieldOf = (r: ReturnType<typeof parse>) =>
  r.success ? null : r.error.issues.map((i) => i.path.join("."));

describe("parseDuration", () => {
  it("reads h:mm:ss, mm:ss and plain seconds", () => {
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("25:00")).toBe(1500);
    expect(parseDuration("1500")).toBe(1500);
  });
  it("rejects nonsense and zero", () => {
    for (const bad of ["", "0", "0:00", "abc", "1:75", "-5", "1:2:3:4"])
      expect(parseDuration(bad)).toBeNull();
  });
});

describe("zonedToUtcIso", () => {
  it("converts 06:30 in Johannesburg to 04:30Z", () => {
    expect(zonedToUtcIso("2026-11-07", "06:30", TZ)).toBe("2026-11-07T04:30:00.000Z");
  });
  it("handles a zone behind UTC", () => {
    expect(zonedToUtcIso("2026-11-07", "06:30", "America/New_York")).toBe(
      "2026-11-07T11:30:00.000Z",
    );
  });
});

describe("manualRunSchema", () => {
  it("accepts a valid run and converts the numbers", () => {
    const r = parse({
      avgHr: "150",
      maxHr: "170",
      cadenceSpm: "160",
      ascentM: "40",
      runType: "easy",
      perceivedEffort: "4",
      notes: "felt good",
    });
    expect(r.success).toBe(true);
    if (r.success)
      expect(r.data).toMatchObject({
        distanceKm: 5,
        durationS: 1500,
        avgHr: 150,
        maxHr: 170,
        perceivedEffort: 4,
        runType: "easy",
      });
  });
  it("treats blank optional fields as not set", () => {
    const r = parse({
      avgHr: "",
      maxHr: "",
      cadenceSpm: "",
      ascentM: "",
      runType: "",
      perceivedEffort: "",
      notes: "",
    });
    expect(r.success).toBe(true);
    if (r.success)
      expect(r.data).toMatchObject({
        avgHr: null,
        runType: null,
        perceivedEffort: null,
        notes: null,
      });
  });
  it.each([
    ["distance 0", { distanceKm: "0" }, "distanceKm"],
    ["duration 0", { duration: "0" }, "duration"],
    ["a future date", { date: "2026-11-08" }, "time"],
    ["a start later today", { time: "15:00" }, "time"],
    ["average above maximum", { avgHr: "170", maxHr: "160" }, "avgHr"],
    ["effort 11", { perceivedEffort: "11" }, "perceivedEffort"],
    ["an impossible date", { date: "2026-13-45" }, "date"],
    ["an impossible time", { time: "25:99" }, "time"],
    [
      "a distance far too short for the time",
      { distanceKm: "0.01", duration: "1:00:00" },
      "distanceKm",
    ],
    ["notes over 2000", { notes: "x".repeat(2001) }, "notes"],
  ])("rejects %s and names the field", (_n, o, field) => {
    expect(fieldOf(parse(o))).toContain(field);
  });
  it("accepts a start earlier today in the profile zone", () => {
    expect(parse({ time: "13:59" }).success).toBe(true); // 11:59Z is before 12:00Z
  });
});

describe("toActivityRow", () => {
  it("builds the manual activity insert", () => {
    const r = manualRunSchema(TZ, NOW).parse({ ...valid, avgHr: "150" });
    expect(toActivityRow(r, TZ, "u1")).toMatchObject({
      user_id: "u1",
      source: "manual",
      sport: "running",
      name: "Morning run",
      started_at: "2026-11-07T04:30:00.000Z",
      timezone: TZ,
      elapsed_s: 1500,
      moving_s: 1500,
      distance_m: 5000,
      avg_hr: 150,
      has_gps: false,
      utc_offset_min: 120,
      run_type: null,
    });
  });
});
