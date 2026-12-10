import { describe, expect, it } from "vitest";
import { mapStyle } from "./style";

describe("mapStyle", () => {
  it("falls back to OpenStreetMap raster tiles without a key", () => {
    const s = mapStyle({ key: undefined, dark: false });
    expect(typeof s).toBe("object");
    expect(JSON.stringify(s)).toContain("openstreetmap.org");
    expect(JSON.stringify(s)).not.toContain("maptiler");
  });

  it("uses MapTiler with a key, and a dark style in dark mode", () => {
    expect(mapStyle({ key: "abc", dark: false })).toContain("key=abc");
    expect(mapStyle({ key: "abc", dark: true })).toContain("dark");
  });

  it("treats an empty key as no key", () => {
    expect(typeof mapStyle({ key: "", dark: false })).toBe("object");
  });
});
