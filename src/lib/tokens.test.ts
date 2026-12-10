import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tokens } from "./tokens";

const css = readFileSync("src/app/globals.css", "utf8").toLowerCase();

describe("design tokens", () => {
  it("matches the design brief for primary", () => {
    expect(tokens.light.primary).toBe("#0B6E69");
    expect(tokens.dark.primary).toBe("#4FC3BA");
  });

  it("has every token hex present in globals.css", () => {
    for (const mode of ["light", "dark"] as const) {
      for (const [name, hex] of Object.entries(tokens[mode])) {
        expect(css, `${mode}.${name}`).toContain(hex.toLowerCase());
      }
    }
  });
});
