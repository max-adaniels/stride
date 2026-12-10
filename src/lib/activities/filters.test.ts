import { describe, expect, it } from "vitest";
import { escapeLike, parseFilters } from "./filters";

describe("parseFilters", () => {
  it("defaults to 30 rows", () => {
    expect(parseFilters({})).toEqual({ limit: 30 });
  });

  it("caps and rounds the limit", () => {
    expect(parseFilters({ limit: "9999" }).limit).toBe(300);
    expect(parseFilters({ limit: "-5" }).limit).toBe(30);
    expect(parseFilters({ limit: "abc" }).limit).toBe(30);
    expect(parseFilters({ limit: "45" }).limit).toBe(60);
  });

  it("swaps reversed ranges", () => {
    const f = parseFilters({ minKm: "10", maxKm: "5", from: "2026-12-01", to: "2026-11-01" });
    expect([f.minKm, f.maxKm]).toEqual([5, 10]);
    expect([f.from, f.to]).toEqual(["2026-11-01", "2026-12-01"]);
  });

  it("drops invalid values instead of throwing", () => {
    const f = parseFilters({
      minKm: "abc",
      runType: "bogus",
      source: "x",
      from: "2026-13-45",
      q: "   ",
    });
    expect(f).toEqual({ limit: 30 });
  });

  it("keeps valid values and takes the first of repeated params", () => {
    const f = parseFilters({ runType: ["easy", "long"], source: "manual", q: " park run " });
    expect(f).toMatchObject({ runType: "easy", source: "manual", q: "park run", limit: 30 });
  });
});

describe("escapeLike", () => {
  it("escapes wildcards and removes PostgREST separators", () => {
    const out = escapeLike('50%_a,b)(c"d\\e');
    expect(out).not.toMatch(/(?<!\\)[%_]/);
    expect(out).not.toMatch(/[,()"]/);
    expect(out).toContain("\\%");
    expect(out).toContain("\\_");
  });
});
