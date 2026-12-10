import { describe, expect, it } from "vitest";
import { parseGarminActivityId } from "./garmin-id";

describe("parseGarminActivityId", () => {
  it.each([
    ["12345678901_ACTIVITY.fit", 12345678901],
    ["12345678901_activity.FIT", 12345678901],
    ["export/2026/9876543210_ACTIVITY.fit", 9876543210],
  ])("reads the id from %s", (name, id) => expect(parseGarminActivityId(name)).toBe(id));

  it.each(["abc.fit", "2026-11-07-04-30-00.fit", "12345_WELLNESS.fit", "12345_ACTIVITY.gpx"])(
    "returns null for %s",
    (name) => expect(parseGarminActivityId(name)).toBeNull(),
  );
});
