import { describe, expect, it } from "vitest";
import { applyD1Downgrade, verdictFor } from "./verdict";
import { makeInput } from "./test-helpers";
import type { Finding, FindingKind, RuleCode } from "./types";

function f(code: RuleCode, kind: FindingKind): Finding {
  return {
    code,
    kind,
    title: "t",
    explanation: "Explained.",
    evidence: {},
    suggestion: null,
    priority: 1,
  };
}

describe("verdictFor", () => {
  const input = makeInput();
  it("any problem needs attention", () => {
    expect(verdictFor([f("P1", "problem"), f("P2", "strength")], 3, input)).toBe("needs_attention");
  });
  it("2 strengths plus ok and info is strong", () => {
    const fs = [f("P1", "strength"), f("P2", "strength"), f("H1", "ok"), f("D1", "info")];
    expect(verdictFor(fs, 4, input)).toBe("strong");
  });
  it("2 strengths plus a watch is solid", () => {
    expect(verdictFor([f("P1", "strength"), f("P2", "strength"), f("H1", "watch")], 3, input)).toBe(
      "solid",
    );
  });
  it("1 strength is solid", () => {
    expect(verdictFor([f("P1", "strength")], 2, input)).toBe("solid");
  });
  it("assessedCount 1 is not enough data", () => {
    expect(verdictFor([f("P1", "strength")], 1, input)).toBe("not_enough_data");
  });
  it("distance 900 is not enough data even with a problem", () => {
    expect(verdictFor([f("P1", "problem")], 3, makeInput({ distanceM: 900 }))).toBe(
      "not_enough_data",
    );
  });
  it("moving 590 s is not enough data", () => {
    expect(verdictFor([], 3, makeInput({ movingS: 590 }))).toBe("not_enough_data");
  });
});

describe("applyD1Downgrade", () => {
  it("turns H1/H2/W2 problem into watch and appends the doubtful-data sentence, leaves P2 problem alone", () => {
    const out = applyD1Downgrade([
      f("D1", "info"),
      f("H1", "problem"),
      f("H2", "problem"),
      f("W2", "problem"),
      f("P2", "problem"),
    ]);
    const by = (c: string) => out.find((x) => x.code === c)!;
    for (const c of ["H1", "H2", "W2"]) {
      expect(by(c).kind).toBe("watch");
      expect(by(c).explanation).toBe("Explained. Heart-rate data looked doubtful on this run.");
    }
    expect(by("P2").kind).toBe("problem");
    expect(by("P2").explanation).toBe("Explained.");
  });
  it("does nothing without D1", () => {
    expect(applyD1Downgrade([f("H1", "problem")])[0].kind).toBe("problem");
  });
});
