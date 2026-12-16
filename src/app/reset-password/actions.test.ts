// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const updateUser = vi.fn();
const getUser = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { updateUser, getUser } }),
}));
const jar = new Map<string, string>();
const deleted: string[] = [];
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    delete: (name: string) => {
      deleted.push(name);
      jar.delete(name);
    },
  }),
}));
const redirect = vi.fn((to: string) => {
  throw new Error(`NEXT_REDIRECT ${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));
const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));

import { TOO_MANY } from "@/lib/rate-limit";
import { updatePassword } from "./actions";

const form = (password: string, confirm: string) => {
  const f = new FormData();
  f.set("password", password);
  f.set("confirm", confirm);
  return f;
};
const idle = { status: "idle" } as const;

beforeEach(() => {
  jar.clear();
  jar.set("stride-recovery", "1");
  deleted.length = 0;
  updateUser.mockReset().mockResolvedValue({ error: null });
  getUser.mockReset().mockResolvedValue({ data: { user: { id: "u1" } } });
  redirect.mockClear();
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("updatePassword", () => {
  it("refuses without the recovery cookie, sending the user to ask for a new link", async () => {
    jar.clear();
    await expect(updatePassword(idle, form("new password", "new password"))).rejects.toThrow(
      "NEXT_REDIRECT /forgot-password",
    );
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("refuses without a session", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    await expect(updatePassword(idle, form("new password", "new password"))).rejects.toThrow(
      "NEXT_REDIRECT /forgot-password",
    );
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("needs matching passwords of at least 8 characters", async () => {
    const r = await updatePassword(idle, form("new password", "other one"));
    expect(r.fieldErrors?.confirm).toBe("Passwords don't match.");
    const s = await updatePassword(idle, form("short", "short"));
    expect(s.fieldErrors?.password).toBe("Use at least 8 characters.");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("saves the password, clears the recovery cookie and opens the dashboard", async () => {
    await expect(updatePassword(idle, form("new password", "new password"))).rejects.toThrow(
      "NEXT_REDIRECT /",
    );
    expect(updateUser).toHaveBeenCalledWith({ password: "new password" });
    expect(deleted).toContain("stride-recovery");
  });

  it("keeps the cookie and says so when Supabase fails", async () => {
    updateUser.mockResolvedValue({ error: { message: "x" } });
    expect(await updatePassword(idle, form("new password", "new password"))).toEqual({
      status: "error",
      message: "Could not save the password. Try again.",
    });
    expect(deleted).not.toContain("stride-recovery");
  });

  it("refuses a user over the write limit", async () => {
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 30 });
    expect(await updatePassword(idle, form("new password", "new password"))).toEqual({
      status: "error",
      message: TOO_MANY,
    });
    expect(rateLimit).toHaveBeenCalledWith("write", "u1");
    expect(updateUser).not.toHaveBeenCalled();
  });
});
