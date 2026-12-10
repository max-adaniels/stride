import { describe, expect, it } from "vitest";
import { profileInputSchema, resolveMaxHr } from "./profile";

const valid = {
  display_name: "Max",
  birth_year: 1990,
  max_hr: 190,
  resting_hr: 50,
  units: "metric",
  timezone: "Africa/Johannesburg",
  hr_zone_method: "watch",
  theme: "system",
};

const failingPaths = (input: Record<string, unknown>) => {
  const r = profileInputSchema.safeParse({ ...valid, ...input });
  return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
};

describe("profileInputSchema", () => {
  it("accepts a full valid profile", () => {
    expect(profileInputSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ["birth_year", 1919],
    ["birth_year", 2021],
    ["max_hr", 119],
    ["max_hr", 231],
    ["resting_hr", 29],
    ["resting_hr", 101],
  ])("rejects %s = %s", (field, value) => {
    expect(failingPaths({ [field]: value })).toContain(field);
  });

  it("rejects resting heart rate at or above max heart rate", () => {
    expect(failingPaths({ max_hr: 150, resting_hr: 150 })).toContain("resting_hr");
    expect(failingPaths({ max_hr: 150, resting_hr: 160 })).toContain("resting_hr");
  });

  it("rejects an unknown time zone and unknown units", () => {
    expect(failingPaths({ timezone: "Mars/Base" })).toContain("timezone");
    expect(failingPaths({ units: "stones" })).toContain("units");
  });

  it("turns blank optional fields into null and accepts numeric strings from forms", () => {
    const r = profileInputSchema.parse({
      ...valid,
      display_name: "  ",
      birth_year: "",
      max_hr: "",
      resting_hr: "52",
    });
    expect(r.display_name).toBeNull();
    expect(r.birth_year).toBeNull();
    expect(r.max_hr).toBeNull();
    expect(r.resting_hr).toBe(52);
  });
});

describe("resolveMaxHr", () => {
  const now = new Date("2026-06-01");
  it("uses the entered max heart rate as manual", () => {
    expect(resolveMaxHr({ max_hr: 190, birth_year: 1990 }, now)).toEqual({
      value: 190,
      source: "manual",
    });
  });
  it("estimates from birth year when max heart rate is blank", () => {
    expect(resolveMaxHr({ max_hr: null, birth_year: 1990 }, now)).toEqual({
      value: 183,
      source: "estimated",
    });
  });
  it("returns no value when both are blank", () => {
    expect(resolveMaxHr({ max_hr: null, birth_year: null }, now)).toEqual({
      value: null,
      source: "estimated",
    });
  });
});
