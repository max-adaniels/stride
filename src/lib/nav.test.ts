import { describe, expect, it } from "vitest";
import { isActive, navItems } from "./nav";

describe("nav", () => {
  it("has the five items in order", () => {
    expect(navItems.map((i) => i.label)).toEqual([
      "Dashboard",
      "Activities",
      "Import",
      "Trends",
      "Settings",
    ]);
  });

  it("highlights by prefix, except the root", () => {
    expect(isActive("/activities/new", "/activities")).toBe(true);
    expect(isActive("/activities", "/")).toBe(false);
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/activitiesx", "/activities")).toBe(false);
  });

  it("does not treat /body as a nav destination", () => {
    expect(navItems.some((i) => isActive("/body", i.href))).toBe(false);
  });
});
