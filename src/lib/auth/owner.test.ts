import { describe, expect, it } from "vitest";
import { isOwnerEmail } from "./owner";

describe("isOwnerEmail", () => {
  const owner = "owner@example.com";
  it("matches the exact address", () => {
    expect(isOwnerEmail("owner@example.com", owner)).toBe(true);
  });
  it("ignores case and surrounding spaces on either side", () => {
    expect(isOwnerEmail(" Owner@Example.COM ", owner)).toBe(true);
    expect(isOwnerEmail("owner@example.com", "  OWNER@example.com ")).toBe(true);
  });
  it("rejects another address, including lookalikes", () => {
    expect(isOwnerEmail("other@example.com", owner)).toBe(false);
    expect(isOwnerEmail("owner@example.com.evil.io", owner)).toBe(false);
    expect(isOwnerEmail("xowner@example.com", owner)).toBe(false);
  });
  it("rejects missing emails", () => {
    expect(isOwnerEmail(null, owner)).toBe(false);
    expect(isOwnerEmail(undefined, owner)).toBe(false);
    expect(isOwnerEmail("", owner)).toBe(false);
  });
  it("fails closed when OWNER_EMAIL is unset or blank", () => {
    expect(isOwnerEmail("owner@example.com", undefined)).toBe(false);
    expect(isOwnerEmail("owner@example.com", "")).toBe(false);
    expect(isOwnerEmail("", "")).toBe(false);
    expect(isOwnerEmail("  ", "  ")).toBe(false);
  });
});
