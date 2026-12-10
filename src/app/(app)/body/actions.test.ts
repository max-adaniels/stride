// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { argsOf, called, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";

const getUser = vi.fn();
let fake = makeFakeDb();
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser }, from: fake.from }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { acceptRestingHr, deleteMeasurement, saveBodyDetails, saveMeasurement } from "./actions";

const idle = { status: "idle" } as const;
const form = (values: Record<string, string>) => {
  const f = new FormData();
  Object.entries(values).forEach(([k, v]) => f.set(k, v));
  return f;
};
const entry = {
  id: "",
  measured_on: "2026-01-05",
  weight_kg: "72.46",
  body_fat_pct: "",
  resting_hr: "52",
  note: " felt good ",
};
const tz: FakeResult = { data: { timezone: "Africa/Johannesburg" } };

function setup(queues: Record<string, FakeResult[]>) {
  fake = makeFakeDb(queues);
}

beforeEach(() => {
  getUser.mockReset();
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
});

describe("saveMeasurement", () => {
  it("inserts with user_id and the parsed values", async () => {
    setup({ profiles: [tz], body_measurements: [{}] });
    expect(await saveMeasurement(idle, form(entry))).toEqual({
      status: "saved",
      savedAt: expect.any(Number),
    });
    const log = fake.calls.body_measurements[0];
    expect(argsOf(log, "insert")).toEqual([
      {
        user_id: "user-1",
        measured_on: "2026-01-05",
        weight_kg: 72.5,
        body_fat_pct: null,
        resting_hr: 52,
        note: "felt good",
      },
    ]);
  });

  it("updates an existing entry filtered by id and user", async () => {
    setup({ profiles: [tz], body_measurements: [{}] });
    await saveMeasurement(idle, form({ ...entry, id: "b9" }));
    const log = fake.calls.body_measurements[0];
    expect(argsOf(log, "update")?.[0]).toMatchObject({
      measured_on: "2026-01-05",
      weight_kg: 72.5,
    });
    expect(argsOf(log, "update")?.[0]).not.toHaveProperty("user_id");
    expect(called(log, "eq", "id", "b9")).toBe(true);
    expect(called(log, "eq", "user_id", "user-1")).toBe(true);
  });

  it("explains a duplicate date on insert and on edit", async () => {
    const duplicate = { error: { code: "23505", message: "duplicate key" } };
    for (const id of ["", "b9"]) {
      setup({ profiles: [tz], body_measurements: [duplicate] });
      expect(await saveMeasurement(idle, form({ ...entry, id }))).toEqual({
        status: "error",
        fieldErrors: { measured_on: "You already have an entry for this date, edit it instead" },
      });
    }
  });

  it("returns field errors without writing", async () => {
    setup({ profiles: [tz] });
    const r = await saveMeasurement(idle, form({ ...entry, weight_kg: "12" }));
    expect(r).toEqual({
      status: "error",
      fieldErrors: { weight_kg: "Weight must be between 30 and 300 kg" },
    });
    expect(fake.calls.body_measurements).toBeUndefined();
  });

  it("gives a general error on another database failure", async () => {
    setup({ profiles: [tz], body_measurements: [{ error: { code: "XX000", message: "down" } }] });
    expect(await saveMeasurement(idle, form(entry))).toEqual({ status: "error" });
  });

  it("signed out returns an error and writes nothing", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    setup({});
    expect(await saveMeasurement(idle, form(entry))).toEqual({ status: "error" });
    expect(fake.calls.body_measurements).toBeUndefined();
  });
});

describe("deleteMeasurement", () => {
  it("deletes filtered by id and user", async () => {
    setup({ body_measurements: [{}] });
    expect(await deleteMeasurement("b9")).toEqual({ ok: true });
    const log = fake.calls.body_measurements[0];
    expect(called(log, "delete")).toBe(true);
    expect(called(log, "eq", "id", "b9")).toBe(true);
    expect(called(log, "eq", "user_id", "user-1")).toBe(true);
  });

  it("signed out does nothing", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    setup({});
    expect(await deleteMeasurement("b9")).toEqual({ ok: false });
    expect(fake.calls.body_measurements).toBeUndefined();
  });
});

describe("saveBodyDetails", () => {
  it("upserts only user_id, height_cm and sex", async () => {
    setup({ profiles: [{}] });
    expect(await saveBodyDetails(idle, form({ height_cm: "178", sex: "" }))).toEqual({
      status: "saved",
      savedAt: expect.any(Number),
    });
    expect(argsOf(fake.calls.profiles[0], "upsert")).toEqual([
      { user_id: "user-1", height_cm: 178, sex: null },
      { onConflict: "user_id" },
    ]);
  });

  it("rejects a height out of range", async () => {
    setup({});
    expect(await saveBodyDetails(idle, form({ height_cm: "99", sex: "" }))).toEqual({
      status: "error",
      fieldErrors: { height_cm: "Height must be between 100 and 250 cm" },
    });
  });
});

describe("acceptRestingHr", () => {
  it("updates only resting_hr and returns the run count", async () => {
    setup({ profiles: [{}], activities: [{ count: 37 }] });
    expect(await acceptRestingHr(52)).toEqual({ ok: true, totalRuns: 37 });
    const log = fake.calls.profiles[0];
    expect(argsOf(log, "update")).toEqual([{ resting_hr: 52 }]);
    expect(called(log, "eq", "user_id", "user-1")).toBe(true);
    expect(called(fake.calls.activities[0], "eq", "user_id", "user-1")).toBe(true);
  });

  it("rejects values outside 30–100", async () => {
    setup({});
    expect(await acceptRestingHr(29)).toEqual({ ok: false, totalRuns: 0 });
    expect(await acceptRestingHr(52.5)).toEqual({ ok: false, totalRuns: 0 });
    expect(fake.calls.profiles).toBeUndefined();
  });
});
