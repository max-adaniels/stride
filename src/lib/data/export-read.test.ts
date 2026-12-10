import { describe, expect, it, vi } from "vitest";
import { called, makeFakeDb, type FakeResult } from "@/lib/body/fake-db";
import { collectExport, EXPORT_TABLES } from "./export-read";

const blob = (bytes: number[]): FakeResult => ({
  data: { arrayBuffer: async () => new Uint8Array(bytes).buffer },
});
const run = (id: string, sha: string | null, source = "fit") => ({
  id,
  started_at: "2026-12-07T17:00:00Z",
  name: `Run ${id}`,
  run_type: "easy",
  distance_m: 5000,
  moving_s: 1800,
  elapsed_s: 1900,
  avg_pace_s_per_km: 360,
  avg_hr: 150,
  max_hr: 170,
  ascent_m: 10,
  perceived_effort: null,
  notes: null,
  source,
  file_sha256: sha,
});

function setup(extra: Record<string, FakeResult[]> = {}) {
  const queues: Record<string, FakeResult[]> = {
    profiles: [{ data: [{ user_id: "u1", timezone: "Europe/London" }] }],
    activities: [{ data: [run("a", "s1"), run("b", "s2", "gpx"), run("c", null, "manual")] }],
    body_measurements: [
      {
        data: [
          {
            measured_on: "2026-12-10",
            weight_kg: 73,
            body_fat_pct: null,
            resting_hr: null,
            note: null,
          },
        ],
      },
    ],
    activity_streams: [
      { data: { activity_id: "a" } },
      { data: { activity_id: "b" } },
      { data: null },
    ],
    "storage:download": [blob([1]), blob([2])],
    ...extra,
  };
  return makeFakeDb(queues);
}

describe("collectExport", () => {
  it("reads every table for this user, paged", async () => {
    const fake = setup();
    const { files } = await collectExport(fake.db, "u1", "2026-12-10", () => {});
    for (const t of EXPORT_TABLES) {
      const log = fake.calls[t][0];
      expect(called(log, "eq", "user_id", "u1"), t).toBe(true);
      expect(called(log, "range", 0, 999), t).toBe(true);
      expect(files[`data/${t}.json`], t).toBeDefined();
    }
    expect(JSON.parse(files["data/activities.json"] as string)).toHaveLength(3);
  });

  it("writes one stream file per run", async () => {
    const fake = setup();
    const { files } = await collectExport(fake.db, "u1", "2026-12-10", () => {});
    const logs = fake.calls.activity_streams;
    expect(logs).toHaveLength(3);
    expect(called(logs[0], "eq", "activity_id", "a")).toBe(true);
    expect(called(logs[0], "eq", "user_id", "u1")).toBe(true);
    expect(JSON.parse(files["data/streams/a.json"] as string)).toEqual({ activity_id: "a" });
    expect(files["data/streams/c.json"]).toBeUndefined();
  });

  it("adds originals and reports progress", async () => {
    const fake = setup();
    const progress = vi.fn();
    const { files, missing } = await collectExport(fake.db, "u1", "2026-12-10", progress);
    expect(fake.calls["storage:download"].map((l) => l[0][1][0])).toEqual([
      "u1/s1.fit",
      "u1/s2.gpx",
    ]);
    expect([...(files["originals/s1.fit"] as Uint8Array)]).toEqual([1]);
    expect([...(files["originals/s2.gpx"] as Uint8Array)]).toEqual([2]);
    expect(missing).toBe(0);
    expect(progress.mock.calls.map((c) => c[0])).toEqual([
      "Reading your data…",
      "Adding original files: 1 of 2",
      "Adding original files: 2 of 2",
    ]);
  });

  it("writes the readable files", async () => {
    const { files } = await collectExport(setup().db, "u1", "2026-12-10", () => {});
    expect((files["activities.csv"] as string).split("\r\n")[1]).toMatch(/^2026-12-07,Run a,/);
    expect(files["body.csv"]).toContain("2026-12-10,73");
    expect(files["README.txt"]).toContain("Exported on 2026-12-10.");
  });

  it("lists a missing original and keeps going", async () => {
    const fake = setup({ "storage:download": [{ error: { message: "Not found" } }, blob([2])] });
    const { files, missing } = await collectExport(fake.db, "u1", "2026-12-10", () => {});
    expect(missing).toBe(1);
    expect(files["README.txt"]).toContain("2026-12-07 Run a");
    expect(files["originals/s1.fit"]).toBeUndefined();
    expect(files["originals/s2.gpx"]).toBeDefined();
  });

  it("stops on a table read error", async () => {
    const fake = setup({ findings: [{ error: { message: "boom" } }] });
    await expect(collectExport(fake.db, "u1", "2026-12-10", () => {})).rejects.toThrow();
  });

  it("stops on a stream read error", async () => {
    const fake = setup({ activity_streams: [{ error: { message: "boom" } }] });
    await expect(collectExport(fake.db, "u1", "2026-12-10", () => {})).rejects.toThrow();
  });

  it("uses UTC when there is no profile", async () => {
    const fake = setup({ profiles: [{ data: [] }] });
    const { files } = await collectExport(fake.db, "u1", "2026-12-10", () => {});
    expect((files["activities.csv"] as string).split("\r\n")[1]).toMatch(/^2026-12-07,/);
  });
});
