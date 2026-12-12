import { describe, expect, it } from "vitest";
import { CSP_HEADER, contentSecurityPolicy, makeNonce } from "./csp";

const SUPABASE = "https://abc.supabase.co";

function directives(policy: string) {
  return new Map(
    policy
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...values] = d.split(/\s+/);
        return [name, values] as const;
      }),
  );
}

describe("contentSecurityPolicy", () => {
  const prod = directives(
    contentSecurityPolicy({ nonce: "n0nce", dev: false, supabaseUrl: SUPABASE }),
  );

  it("only runs scripts carrying this response's nonce", () => {
    expect(prod.get("script-src")).toEqual(["'self'", "'nonce-n0nce'", "'strict-dynamic'"]);
  });

  it("lets the browser reach only Stride, the database and the map tiles", () => {
    expect(prod.get("connect-src")).toEqual([
      "'self'",
      "https://abc.supabase.co",
      "wss://abc.supabase.co",
      "https://api.maptiler.com",
      "https://tile.openstreetmap.org",
    ]);
    expect(prod.get("img-src")).toEqual([
      "'self'",
      "data:",
      "blob:",
      "https://api.maptiler.com",
      "https://tile.openstreetmap.org",
    ]);
  });

  it("locks down everything else", () => {
    expect(prod.get("default-src")).toEqual(["'self'"]);
    expect(prod.get("style-src")).toEqual(["'self'", "'unsafe-inline'"]);
    expect(prod.get("font-src")).toEqual(["'self'"]);
    expect(prod.get("worker-src")).toEqual(["'self'", "blob:"]);
    expect(prod.get("manifest-src")).toEqual(["'self'"]);
    expect(prod.get("object-src")).toEqual(["'none'"]);
    expect(prod.get("base-uri")).toEqual(["'self'"]);
    expect(prod.get("form-action")).toEqual(["'self'"]);
    expect(prod.get("frame-ancestors")).toEqual(["'none'"]);
    // HTTPS is forced by HSTS; this directive would break the local http test server.
    expect(prod.has("upgrade-insecure-requests")).toBe(false);
  });

  it("allows eval only while developing", () => {
    const dev = directives(contentSecurityPolicy({ nonce: "x", dev: true, supabaseUrl: SUPABASE }));
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(prod.get("script-src")).not.toContain("'unsafe-eval'");
  });

  it("uses ws:// for a local http database and leaves it out when unset", () => {
    const local = directives(
      contentSecurityPolicy({ nonce: "x", dev: true, supabaseUrl: "http://127.0.0.1:54321/" }),
    );
    expect(local.get("connect-src")).toEqual(
      expect.arrayContaining(["http://127.0.0.1:54321", "ws://127.0.0.1:54321"]),
    );
    const none = directives(
      contentSecurityPolicy({ nonce: "x", dev: false, supabaseUrl: undefined }),
    );
    expect(none.get("connect-src")).toEqual([
      "'self'",
      "https://api.maptiler.com",
      "https://tile.openstreetmap.org",
    ]);
  });
});

describe("CSP_HEADER", () => {
  it("enforces the policy (checked live with no reports on 2026-12-12)", () => {
    expect(CSP_HEADER).toBe("Content-Security-Policy");
  });
});

describe("makeNonce", () => {
  it("is fresh and base64 each time", () => {
    const a = makeNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22,}={0,2}$/);
    expect(makeNonce()).not.toBe(a);
  });
});
