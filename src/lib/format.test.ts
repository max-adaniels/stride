import { describe, expect, it } from "vitest";
import {
  formatCadence,
  formatDistanceKm,
  formatDuration,
  formatHr,
  formatLocalDateTime,
  formatPace,
  paceFromSpeed,
} from "./format";

describe("format", () => {
  it("formats pace", () => {
    expect(formatPace(342)).toBe("5:42 /km");
    expect(formatPace(359.6)).toBe("6:00 /km");
    expect(formatPace(null)).toBe("–");
    expect(formatPace(Infinity)).toBe("–");
  });

  it("formats duration", () => {
    expect(formatDuration(2530)).toBe("42:10");
    expect(formatDuration(3735)).toBe("1:02:15");
  });

  it("formats distance, heart rate and cadence", () => {
    expect(formatDistanceKm(8430)).toBe("8.43 km");
    expect(formatHr(152)).toBe("152 bpm");
    expect(formatHr(null)).toBe("–");
    expect(formatCadence(168)).toBe("168 spm");
    expect(formatCadence(null)).toBe("–");
  });

  it("formats local date and time from the run's own offset", () => {
    expect(formatLocalDateTime("2026-11-07T16:35:00Z", 120)).toBe("Sat 7 Nov 2026, 18:35");
    expect(formatLocalDateTime("2026-11-07T16:35:00Z", null)).toBe("Sat 7 Nov 2026, 18:35");
    expect(formatLocalDateTime("2026-11-07T16:35:00Z", null, "UTC")).toBe("Sat 7 Nov 2026, 16:35");
  });

  it("derives pace from speed, ignoring near-stationary samples", () => {
    expect(paceFromSpeed(3)).toBeCloseTo(333.33, 1);
    expect(paceFromSpeed(0.2)).toBeNull();
    expect(paceFromSpeed(null)).toBeNull();
  });
});
