// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});

import { TOO_MANY } from "@/lib/rate-limit";
import { limitAction } from "./rate-limit-action";

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true });
});

describe("limitAction", () => {
  it("returns the too-many message when the user is over the bucket's limit", async () => {
    rateLimit.mockResolvedValue({ ok: false, retryAfter: 10 });
    expect(await limitAction("write", "user-1")).toBe(TOO_MANY);
    expect(rateLimit).toHaveBeenCalledWith("write", "user-1");
  });
  it("returns null within the limit", async () => {
    expect(await limitAction("write", "user-1")).toBeNull();
  });
});
