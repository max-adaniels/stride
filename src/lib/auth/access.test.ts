import { describe, expect, it } from "vitest";
import { decideAccess } from "./access";

const OWNER = "owner@example.com";
const appPaths = ["/", "/settings", "/import", "/activities/sample/edit", "/body"];

describe("decideAccess", () => {
  it("lets anyone reach the sign-in page and the auth callback", () => {
    for (const email of [null, "other@example.com", OWNER]) {
      for (const pathname of ["/login", "/auth/callback"]) {
        expect(decideAccess({ pathname, email, ownerEmail: OWNER })).toBe("allow");
      }
    }
  });
  it("lets anyone fetch the app's install files, which hold nothing personal", () => {
    for (const pathname of ["/manifest.webmanifest", "/sw.js", "/icon", "/apple-icon"]) {
      expect(decideAccess({ pathname, email: null, ownerEmail: OWNER })).toBe("allow");
    }
  });
  it("keeps look-alike paths private", () => {
    for (const pathname of ["/sw.js/x", "/manifest.webmanifest/", "/icons", "/iconic"]) {
      expect(decideAccess({ pathname, email: null, ownerEmail: OWNER })).toBe("to-login");
    }
  });
  it("sends signed-out visitors to login", () => {
    for (const pathname of appPaths) {
      expect(decideAccess({ pathname, email: null, ownerEmail: OWNER })).toBe("to-login");
    }
  });
  it("denies a signed-in non-owner", () => {
    for (const pathname of appPaths) {
      expect(decideAccess({ pathname, email: "other@example.com", ownerEmail: OWNER })).toBe(
        "deny",
      );
    }
  });
  it("allows the owner everywhere", () => {
    for (const pathname of appPaths) {
      expect(decideAccess({ pathname, email: "Owner@Example.com", ownerEmail: OWNER })).toBe(
        "allow",
      );
    }
  });
  it("never allows an app page when OWNER_EMAIL is unset", () => {
    for (const pathname of appPaths) {
      for (const email of [null, OWNER]) {
        expect(decideAccess({ pathname, email, ownerEmail: undefined })).not.toBe("allow");
      }
    }
  });
  it("does not treat lookalike paths as public", () => {
    for (const pathname of ["/login-evil", "/loginx", "/auth/callbackx", "/x/login"]) {
      expect(decideAccess({ pathname, email: null, ownerEmail: OWNER })).toBe("to-login");
    }
  });
});
