import { describe, expect, it } from "vitest";
import { bodyDetailsSchema, measurementSchema } from "./schema";

const TZ = "Africa/Johannesburg";
const NOW = new Date("2026-12-10T08:00:00Z");
const base = {
  id: "",
  measured_on: "2026-12-09",
  weight_kg: "72.4",
  body_fat_pct: "",
  resting_hr: "",
  note: "",
};

function errors(input: Record<string, string>, tz = TZ, now = NOW) {
  const r = measurementSchema(tz, now).safeParse(input);
  return r.success
    ? {}
    : Object.fromEntries(r.error.issues.map((i) => [i.path.join("."), i.message]));
}

describe("measurementSchema", () => {
  it("accepts a valid entry and rounds weight to 1 decimal place", () => {
    const r = measurementSchema(TZ, NOW).parse({ ...base, weight_kg: "72.46" });
    expect(r.weight_kg).toBe(72.5);
  });

  it("rejects weight 29.9 and 300.1", () => {
    expect(errors({ ...base, weight_kg: "29.9" }).weight_kg).toBe(
      "Weight must be between 30 and 300 kg",
    );
    expect(errors({ ...base, weight_kg: "300.1" }).weight_kg).toBe(
      "Weight must be between 30 and 300 kg",
    );
    expect(errors({ ...base, weight_kg: "" }).weight_kg).toBe(
      "Weight must be between 30 and 300 kg",
    );
  });

  it("rejects body fat 2.9 and resting heart rate 101", () => {
    expect(errors({ ...base, body_fat_pct: "2.9" }).body_fat_pct).toBe(
      "Body fat must be between 3 and 60%",
    );
    expect(errors({ ...base, resting_hr: "101" }).resting_hr).toBe(
      "Resting heart rate must be between 30 and 100",
    );
  });

  it("blank optional fields become null", () => {
    expect(measurementSchema(TZ, NOW).parse(base)).toEqual({
      id: null,
      measured_on: "2026-12-09",
      weight_kg: 72.4,
      body_fat_pct: null,
      resting_hr: null,
      note: null,
    });
  });

  it("rejects tomorrow", () => {
    expect(errors({ ...base, measured_on: "2026-12-11" }).measured_on).toBe(
      "The date can't be in the future",
    );
  });

  it("accepts today in Pacific/Auckland at 00:30 local when UTC is still yesterday", () => {
    const now = new Date("2026-12-09T11:30:00Z");
    expect(errors({ ...base, measured_on: "2026-12-10" }, "Pacific/Auckland", now)).toEqual({});
  });

  it("rejects a malformed date", () => {
    expect(errors({ ...base, measured_on: "10/12/2026" }).measured_on).toBe("Enter a date");
  });
});

describe("bodyDetailsSchema", () => {
  it("height 99 rejected, blank sex becomes null", () => {
    expect(bodyDetailsSchema.safeParse({ height_cm: "99", sex: "" }).success).toBe(false);
    expect(bodyDetailsSchema.parse({ height_cm: "178.4", sex: "" })).toEqual({
      height_cm: 178.4,
      sex: null,
    });
    expect(bodyDetailsSchema.parse({ height_cm: "", sex: "female" })).toEqual({
      height_cm: null,
      sex: "female",
    });
  });
});
