import { describe, expect, it } from "vitest";
import { editSchema } from "./edit";

const ok = { name: "Morning run", runType: "easy", perceivedEffort: "6", notes: "Felt good" };

describe("editSchema", () => {
  it("accepts valid values and trims the name", () => {
    const r = editSchema.parse({ ...ok, name: "  Park run  " });
    expect(r).toEqual({
      name: "Park run",
      run_type: "easy",
      perceived_effort: 6,
      notes: "Felt good",
    });
  });

  it("accepts blank run type, effort and notes", () => {
    const r = editSchema.parse({ name: "Run", runType: "", perceivedEffort: "", notes: "  " });
    expect(r).toEqual({ name: "Run", run_type: null, perceived_effort: null, notes: null });
  });

  it("rejects an empty name", () => {
    expect(editSchema.safeParse({ ...ok, name: "   " }).success).toBe(false);
  });

  it("rejects effort outside 1 to 10 and non-integers", () => {
    for (const e of ["0", "11", "5.5", "abc"]) {
      expect(editSchema.safeParse({ ...ok, perceivedEffort: e }).success, e).toBe(false);
    }
  });

  it("rejects an unknown run type and a 2,001-character note", () => {
    expect(editSchema.safeParse({ ...ok, runType: "sprint" }).success).toBe(false);
    expect(editSchema.safeParse({ ...ok, notes: "x".repeat(2001) }).success).toBe(false);
  });

  it("rejects a name over 120 characters", () => {
    expect(editSchema.safeParse({ ...ok, name: "x".repeat(121) }).success).toBe(false);
  });
});
