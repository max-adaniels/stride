import { describe, expect, it } from "vitest";
import { fileKey, filterNewFiles, seenKeysFor } from "./watch-folder";

const f = (name: string, size = 10, lastModified = 1000) => ({ name, size, lastModified });

describe("watch folder helpers", () => {
  it("keys a file by name, size and modified time", () => {
    expect(fileKey(f("a.fit", 5, 77))).toBe("a.fit:5:77");
  });
  it("drops files whose key was seen before and keeps new or changed ones", () => {
    const seen = new Set([fileKey(f("a.fit")), fileKey(f("b.fit", 10, 1000))]);
    const out = filterNewFiles([f("a.fit"), f("b.fit", 11, 1000), f("c.fit")], seen);
    expect(out.map((x) => x.name)).toEqual(["b.fit", "c.fit"]);
  });
  it("marks imported and duplicate files as seen but leaves failed ones to retry", () => {
    const files = [f("a.fit"), f("b.fit"), f("c.fit")];
    const keys = seenKeysFor(files, [
      { file: "a.fit", status: "imported" },
      { file: "b.fit", status: "duplicate" },
      { file: "c.fit", status: "failed" },
    ]);
    expect(keys).toEqual([fileKey(files[0]), fileKey(files[1])]);
  });

  it("also remembers files that are not activities, so they are not read every visit", () => {
    const f = { name: "m.fit", size: 1, lastModified: 1 };
    expect(
      seenKeysFor([f], [{ file: "m.fit", status: "failed", reason: "Not an activity file" }]),
    ).toEqual([fileKey(f)]);
  });
});
