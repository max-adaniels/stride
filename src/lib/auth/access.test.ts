import { describe, expect, it } from "vitest";
import { decideAccess } from "./access";

const appPaths = [
  "/",
  "/settings",
  "/import",
  "/activities/sample/edit",
  "/body",
  "/reset-password",
];
const authPages = ["/login", "/register"];

describe("decideAccess", () => {
  it("lets a signed-out visitor reach the sign-in and register pages", () => {
    for (const pathname of authPages) {
      expect(decideAccess({ pathname, signedIn: false })).toBe("allow");
    }
  });
  it("sends a signed-in user away from those pages to the dashboard", () => {
    for (const pathname of authPages) {
      expect(decideAccess({ pathname, signedIn: true })).toBe("to-home");
    }
  });
  it("lets a signed-in user ask for a reset link (e.g. after a reset link expired)", () => {
    for (const signedIn of [false, true]) {
      expect(decideAccess({ pathname: "/forgot-password", signedIn })).toBe("allow");
    }
  });
  it("lets anyone reach the email-link landing route", () => {
    for (const signedIn of [false, true]) {
      expect(decideAccess({ pathname: "/auth/confirm", signedIn })).toBe("allow");
    }
  });
  it("no longer treats the old magic-link callback as public", () => {
    expect(decideAccess({ pathname: "/auth/callback", signedIn: false })).toBe("to-login");
  });
  it("lets anyone fetch the app's install files, which hold nothing personal", () => {
    for (const pathname of ["/manifest.webmanifest", "/sw.js", "/icon", "/apple-icon"]) {
      expect(decideAccess({ pathname, signedIn: false })).toBe("allow");
    }
  });
  it("keeps look-alike paths private", () => {
    for (const pathname of [
      "/sw.js/x",
      "/manifest.webmanifest/",
      "/icons",
      "/iconic",
      "/login/x",
    ]) {
      expect(decideAccess({ pathname, signedIn: false })).toBe("to-login");
    }
  });
  it("sends signed-out visitors to login", () => {
    for (const pathname of appPaths) {
      expect(decideAccess({ pathname, signedIn: false })).toBe("to-login");
    }
  });
  it("lets any signed-in user into the app", () => {
    for (const pathname of appPaths) {
      expect(decideAccess({ pathname, signedIn: true })).toBe("allow");
    }
  });
});
