import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { profileInputSchema } from "./profile";
import {
  PICKER_THEMES,
  THEME_IDS,
  isDarkTheme,
  pickerIdFor,
  statusBarColour,
  themeFor,
} from "./themes";

const validProfile = {
  display_name: "",
  birth_year: "",
  max_hr: "",
  resting_hr: "",
  units: "metric",
  timezone: "UTC",
  hr_zone_method: "watch",
};

describe("themes", () => {
  it("lists the seven stored values in order", () => {
    expect(THEME_IDS).toEqual(["system", "light", "dark", "track", "night", "race", "trail"]);
  });

  it("the profile schema accepts a new theme and rejects an unknown one", () => {
    expect(profileInputSchema.safeParse({ ...validProfile, theme: "race" }).success).toBe(true);
    expect(profileInputSchema.safeParse({ ...validProfile, theme: "neon" }).success).toBe(false);
  });

  it("treats an unknown or missing value as system", () => {
    expect(themeFor("neon")).toBe("system");
    expect(themeFor(undefined)).toBe("system");
    expect(themeFor("trail")).toBe("trail");
  });

  it("knows which resolved themes are dark", () => {
    for (const t of ["dark", "track", "night"]) expect(isDarkTheme(t)).toBe(true);
    for (const t of ["light", "race", "trail", undefined]) expect(isDarkTheme(t)).toBe(false);
  });

  it("gives the status-bar colour of a theme, or null for Calm", () => {
    expect(statusBarColour("night")).toBe("#0B1426");
    expect(statusBarColour("light")).toBeNull();
    expect(statusBarColour("dark")).toBeNull();
    expect(statusBarColour(undefined)).toBeNull();
  });

  it("maps the three Calm values to the Calm picker card", () => {
    expect(pickerIdFor("dark")).toBe("calm");
    expect(pickerIdFor("system")).toBe("calm");
    expect(pickerIdFor("race")).toBe("race");
    expect(PICKER_THEMES.map((t) => t.id)).toEqual(["calm", "track", "night", "race", "trail"]);
  });

  it("the migration allows each of the seven values", () => {
    const sql = readFileSync(
      join(process.cwd(), "supabase/migrations/20261217000001_more_themes.sql"),
      "utf8",
    );
    for (const id of THEME_IDS) expect(sql).toContain(`'${id}'`);
  });
});
