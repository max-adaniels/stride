// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
const createAdmin = vi.fn(() => ({ rpc }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => createAdmin() }));

import { clientIp, emailSubject, rateLimit, tooManyRequests } from "./rate-limit";

beforeEach(() => {
  rpc.mockReset();
  createAdmin.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("rateLimit", () => {
  it("allows a request within the limit and counts it under bucket:subject", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    await expect(rateLimit("sign-in", "1.2.3.4")).resolves.toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("hit_rate_limit", {
      p_key: "sign-in:1.2.3.4",
      p_limit: 10,
      p_window_seconds: 300,
    });
  });

  it("refuses over the limit with the seconds left in the window", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000 * 1000); // epoch second 1000: the 300s window started at 900, ends at 1200
    rpc.mockResolvedValue({ data: false, error: null });
    await expect(rateLimit("sign-in", "1.2.3.4")).resolves.toEqual({ ok: false, retryAfter: 200 });
  });

  it("fails open and logs when the counter returns an error", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await expect(rateLimit("write", "u1")).resolves.toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
  });

  it("fails open when the admin client cannot be created", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    createAdmin.mockImplementationOnce(() => {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
    });
    await expect(rateLimit("write", "u1")).resolves.toEqual({ ok: true });
  });
});

describe("clientIp", () => {
  it("takes the first x-forwarded-for entry, trimmed", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": " 9.9.9.9 , 10.0.0.1" }))).toBe("9.9.9.9");
  });
  it("falls back to x-real-ip", () => {
    expect(clientIp(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
  });
  it("says unknown when neither header is there", () => {
    expect(clientIp(new Headers())).toBe("unknown");
  });
});

describe("tooManyRequests", () => {
  it("is a 429 with Retry-After and a JSON error", async () => {
    const res = tooManyRequests(42);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("42");
    expect(await res.json()).toEqual({ error: "Too many requests" });
  });
});

describe("emailSubject", () => {
  it("is a SHA-256 of the address, so the counter table holds no email addresses", () => {
    const subject = emailSubject("a@example.com");
    expect(subject).toMatch(/^[0-9a-f]{64}$/);
    expect(subject).toBe(emailSubject("a@example.com"));
    expect(subject).not.toBe(emailSubject("b@example.com"));
  });
});
