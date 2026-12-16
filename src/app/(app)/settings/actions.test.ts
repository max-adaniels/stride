import { beforeEach, describe, expect, it, vi } from "vitest";

const getUser = vi.fn();
const upsert = vi.fn();
const maybeSingle = vi.fn();
const selectChain = { select: () => selectChain, eq: () => selectChain, maybeSingle };
const from = vi.fn(() => ({ upsert, ...selectChain }));
const limitAction = vi.hoisted(() => vi.fn(async (): Promise<string | null> => null));
vi.mock("@/lib/rate-limit-action", () => ({ limitAction }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { saveProfile } from "./actions";

const idle = { status: "idle" } as const;
const form = (values: Record<string, string>) => {
  const f = new FormData();
  Object.entries(values).forEach(([k, v]) => f.set(k, v));
  return f;
};
const valid = {
  display_name: "Max",
  birth_year: "1990",
  max_hr: "190",
  resting_hr: "50",
  units: "metric",
  timezone: "Africa/Johannesburg",
  hr_zone_method: "reserve",
  theme: "dark",
};

const stored = (over: Record<string, unknown> = {}) => ({
  birth_year: 1990,
  max_hr: 190,
  resting_hr: 50,
  hr_zone_method: "reserve",
  hr_zone_bounds: null,
  ...over,
});

beforeEach(() => {
  for (const m of [getUser, upsert, from, maybeSingle]) m.mockClear();
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  maybeSingle.mockResolvedValue({ data: stored(), error: null });
  upsert.mockResolvedValue({ error: null });
});

describe("saveProfile", () => {
  it("saves the signed-in user's own row as manual when max heart rate is entered", async () => {
    expect(await saveProfile(idle, form(valid))).toEqual({
      status: "saved",
      recheck: false,
      savedAt: expect.any(Number),
    });
    expect(from).toHaveBeenCalledWith("profiles");
    expect(upsert).toHaveBeenCalledWith(
      {
        user_id: "user-1",
        display_name: "Max",
        birth_year: 1990,
        max_hr: 190,
        resting_hr: 50,
        units: "metric",
        timezone: "Africa/Johannesburg",
        hr_zone_method: "reserve",
        theme: "dark",
        hr_source: "manual",
      },
      { onConflict: "user_id" },
    );
  });

  it("marks the source as estimated when max heart rate is blank", async () => {
    await saveProfile(idle, form({ ...valid, max_hr: "" }));
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ max_hr: null, hr_source: "estimated" }),
      expect.anything(),
    );
  });

  it("returns a field error and saves nothing when resting is not below max", async () => {
    const result = await saveProfile(idle, form({ ...valid, max_hr: "140", resting_hr: "150" }));
    expect(result.status).toBe("error");
    expect(result.fieldErrors?.resting_hr).toBeTruthy();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("refuses when nobody is signed in", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect((await saveProfile(idle, form(valid))).status).toBe("error");
    expect(upsert).not.toHaveBeenCalled();
  });

  it.each([
    ["max heart rate", { max_hr: "185" }],
    ["resting heart rate", { resting_hr: "55" }],
    ["zone method", { hr_zone_method: "watch" }],
    ["birth year", { birth_year: "1985" }],
  ])("asks for a re-check when %s changed", async (_name, change) => {
    const result = await saveProfile(idle, form({ ...valid, ...change }));
    expect(result).toEqual({ status: "saved", recheck: true, savedAt: expect.any(Number) });
  });

  it("does not ask for a re-check when only other fields changed", async () => {
    const result = await saveProfile(
      idle,
      form({ ...valid, display_name: "Max A", theme: "light", units: "imperial" }),
    );
    expect(result).toEqual({ status: "saved", recheck: false, savedAt: expect.any(Number) });
  });

  it("treats a first save with heart-rate values as changed", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect((await saveProfile(idle, form(valid))).recheck).toBe(true);
  });

  it("does not ask for a re-check when the stored profile could not be read", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });
    const result = await saveProfile(idle, form(valid));
    expect(result.status).toBe("saved");
    expect(result.recheck).toBe(false);
  });

  it("reports a database error", async () => {
    upsert.mockResolvedValue({ error: { message: "boom" } });
    expect((await saveProfile(idle, form(valid))).status).toBe("error");
  });
});

const TOO = "Too many attempts. Try again in a few minutes.";

describe("rate limit", () => {
  it("saveProfile refuses a user over the write limit before writing anything", async () => {
    limitAction.mockResolvedValueOnce(TOO);
    expect(await saveProfile(idle, form(valid))).toEqual({ status: "error", formError: TOO });
    expect(limitAction).toHaveBeenCalledWith("write", "user-1");
  });
});
