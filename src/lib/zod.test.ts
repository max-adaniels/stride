import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "./zod";

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("zod setup", () => {
  it("never tries new Function, which the security policy refuses", () => {
    expect(z.config().jitless).toBe(true);
  });

  it("is the only module that imports zod directly", () => {
    const direct = sourceFiles(join(process.cwd(), "src"))
      .filter((f) => /from "zod"/.test(readFileSync(f, "utf8")))
      .map((f) => f.slice(process.cwd().length + 1).replaceAll("\\", "/"));
    expect(direct).toEqual(["src/lib/zod.ts"]);
  });
});
