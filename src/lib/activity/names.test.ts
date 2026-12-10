import { describe, expect, it } from "vitest";
import { defaultActivityName } from "./names";

describe("defaultActivityName", () => {
  it.each([
    ["2026-11-07T03:30:00Z", 120, "Morning run"],
    ["2026-11-07T10:00:00Z", 120, "Afternoon run"],
    ["2026-11-07T16:00:00Z", 120, "Evening run"],
    ["2026-11-07T20:30:00Z", 120, "Night run"],
    ["2026-11-07T01:00:00Z", 0, "Night run"],
  ])("%s at offset %i is %s", (iso, offset, expected) => {
    expect(defaultActivityName(iso, offset)).toBe(expected);
  });
});
