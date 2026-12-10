import { describe, expect, it } from "vitest";
import { classifyDuplicate, duplicateFilter } from "./duplicates";

const base = {
  fileSha256: "a".repeat(64),
  garminActivityId: 99 as number | null,
  startedAt: "2026-11-07T04:30:00.000Z",
  movingS: 1700,
};
const row = (o: object = {}) => ({
  id: "x",
  file_sha256: "z".repeat(64),
  garmin_activity_id: null as number | null,
  started_at: "2025-01-01T00:00:00Z",
  moving_s: 5,
  ...o,
});

describe("classifyDuplicate", () => {
  it("returns null with no candidates", () => expect(classifyDuplicate([], base)).toBeNull());
  it("matches the same file contents first", () => {
    expect(
      classifyDuplicate([row({ file_sha256: base.fileSha256, garmin_activity_id: 99 })], base),
    ).toBe("same file");
  });
  it("matches the same Garmin activity id", () => {
    expect(classifyDuplicate([row({ garmin_activity_id: 99 })], base)).toBe("same Garmin activity");
  });
  it("matches a start within 5 s and duration within 5 s", () => {
    expect(
      classifyDuplicate([row({ started_at: "2026-11-07T04:30:04Z", moving_s: 1704 })], base),
    ).toBe("same start time and duration");
  });
  it("does not match a start 6 s away or a duration 6 s away", () => {
    expect(
      classifyDuplicate([row({ started_at: "2026-11-07T04:30:06Z", moving_s: 1700 })], base),
    ).toBeNull();
    expect(
      classifyDuplicate([row({ started_at: "2026-11-07T04:30:00Z", moving_s: 1706 })], base),
    ).toBeNull();
  });
  it("ignores a Garmin id when the new file has none", () => {
    expect(
      classifyDuplicate([row({ garmin_activity_id: 99 })], { ...base, garminActivityId: null }),
    ).toBeNull();
  });
});

describe("duplicateFilter", () => {
  it("builds a filter covering hash, Garmin id and a start window", () => {
    const f = duplicateFilter(base);
    expect(f).toContain(`file_sha256.eq.${base.fileSha256}`);
    expect(f).toContain("garmin_activity_id.eq.99");
    expect(f).toContain("started_at.gte.2026-11-07T04:29:55.000Z");
    expect(f).toContain("started_at.lte.2026-11-07T04:30:05.000Z");
  });
  it("omits the Garmin clause when there is no id", () => {
    expect(duplicateFilter({ ...base, garminActivityId: null })).not.toContain(
      "garmin_activity_id",
    );
  });
});
