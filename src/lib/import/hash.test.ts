// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./hash";

describe("sha256Hex", () => {
  it("matches the known vector for 'abc'", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("hashes only the visible window of a subarray", async () => {
    const whole = new TextEncoder().encode("xxabcxx");
    expect(await sha256Hex(whole.subarray(2, 5))).toBe(
      await sha256Hex(new TextEncoder().encode("abc")),
    );
  });
});
