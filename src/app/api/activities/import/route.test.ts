// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildFitFile } from "../../../../../tests/fixtures/build-fit";
import { parseFit } from "@/lib/import/fit";
import { fakeQuery, jsonRequest } from "../../test-helpers";

const getUser = vi.fn();
const rpc = vi.fn();
const tables: Record<string, { data: unknown; error: unknown }> = {};
const calls: Record<string, [string, unknown[]][]> = {};
const defaultFrom = (table: string) => {
  calls[table] ??= [];
  return fakeQuery(tables[table] ?? { data: null, error: null }, calls[table]);
};
const from = vi.fn(defaultFrom);

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ from, rpc }) }));

const analyseAndSave = vi.fn();
vi.mock("@/lib/analysis/server", () => ({
  analyseAndSave: (...a: unknown[]) => analyseAndSave(...a),
}));

const rateLimit = vi.fn();
vi.mock("@/lib/rate-limit", async () => {
  const actual = await vi.importActual<typeof import("@/lib/rate-limit")>("@/lib/rate-limit");
  return { ...actual, rateLimit: (...a: unknown[]) => rateLimit(...a) };
});
vi.mock("server-only", () => ({}));
import { POST } from "./route";

const JOB = "11111111-1111-4111-8111-111111111111";
const SHA = "c".repeat(64);
const activity = { ...parseFit(buildFitFile(), "12345678901_ACTIVITY.fit"), fileSha256: SHA };
const post = (body: unknown) => POST(jsonRequest("/api/activities/import", body));

beforeEach(() => {
  rateLimit.mockReset().mockResolvedValue({ ok: true });
  getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "a@example.com" } } });
  rpc.mockReset().mockResolvedValue({ data: "new-activity-id", error: null });
  from.mockClear().mockImplementation(defaultFrom);
  for (const k of Object.keys(calls)) delete calls[k];
  analyseAndSave.mockReset().mockResolvedValue({ ok: true, verdict: "solid" });
  tables.import_jobs = { data: { id: JOB }, error: null };
  tables.activities = { data: [], error: null };
  tables.profiles = { data: null, error: null };
});

describe("POST /api/activities/import", () => {
  it("scopes the job and duplicate queries to the signed-in user", async () => {
    await post({ jobId: JOB, activity });
    expect(calls.import_jobs).toContainEqual(["eq", ["user_id", "user-1"]]);
    expect(calls.import_jobs).toContainEqual(["eq", ["id", JOB]]);
    expect(calls.activities).toContainEqual(["eq", ["user_id", "user-1"]]);
    const or = calls.activities.find(([m]) => m === "or")?.[1][0] as string;
    expect(or).toContain(`file_sha256.eq.${SHA}`);
  });

  it("refuses an activity whose pace would not fit the database", async () => {
    const res = await post({ jobId: JOB, activity: { ...activity, distanceM: 20, movingS: 3600 } });
    expect(res.status).toBe(422);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("works out the local offset and name for GPX/TCX from the profile time zone", async () => {
    tables.profiles = { data: { timezone: "Africa/Johannesburg" }, error: null };
    await post({
      jobId: JOB,
      activity: {
        ...activity,
        source: "gpx",
        name: "Night run",
        utcOffsetMin: 0,
        startedAt: "2026-11-07T04:00:00.000Z",
      },
    });
    const sent = rpc.mock.calls[0][1].p_activity as { utc_offset_min: number; name: string };
    expect(sent.utc_offset_min).toBe(120);
    expect(sent.name).toBe("Morning run");
  });

  it("returns 401 without a session, touching no data", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await post({ jobId: JOB, activity })).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("returns 429 with Retry-After when the user is over the rate limit", async () => {
    rateLimit.mockResolvedValueOnce({ ok: false, retryAfter: 60 });
    const res = await post({ jobId: JOB, activity });
    expect(res.status).toBe(429);
    expect(rateLimit).toHaveBeenCalledWith("import", "user-1");
    expect(res.headers.get("Retry-After")).toBe("60");
  });

  it("rejects malformed JSON, an invalid activity and an oversize body without database calls", async () => {
    const bad = await post("{not json");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ status: "failed" });
    const invalid = await post({ jobId: JOB, activity: { ...activity, movingS: 0 } });
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).reason).toEqual(expect.any(String));
    const huge = await post(JSON.stringify({ jobId: JOB, pad: "x".repeat(4_100_000) }));
    expect(huge.status).toBe(413);
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a job id that is not the signed-in user's", async () => {
    tables.import_jobs = { data: null, error: null };
    const res = await post({ jobId: JOB, activity });
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("Unknown import job");
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["same file", { file_sha256: SHA }],
    ["same Garmin activity", { garmin_activity_id: 12345678901 }],
    ["same start time and duration", { started_at: "2026-11-07T04:30:02.000Z", moving_s: 2702 }],
  ])("reports %s as a duplicate without writing", async (reason, match) => {
    tables.activities = {
      data: [
        {
          id: "old",
          file_sha256: "z".repeat(64),
          garmin_activity_id: null,
          started_at: "2020-01-01T00:00:00Z",
          moving_s: 1,
          ...match,
        },
      ],
      error: null,
    };
    const res = await post({ jobId: JOB, activity });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "duplicate", reason });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("imports once, with p_user taken from the session and never from the body", async () => {
    const res = await post({ jobId: JOB, activity, userId: "attacker", user_id: "attacker" });
    expect(await res.json()).toEqual({
      status: "imported",
      activityId: "new-activity-id",
      olderThanExisting: false,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe("import_activity");
    expect(args.p_user).toBe("user-1");
    expect(args.p_job).toBe(JOB);
    expect(args.p_activity.file_sha256).toBe(SHA);
    expect(args.p_splits.length).toBeGreaterThan(0);
  });

  it("analyses the new run for the session user after importing it", async () => {
    await post({ jobId: JOB, activity });
    expect(analyseAndSave).toHaveBeenCalledTimes(1);
    expect(analyseAndSave.mock.calls[0].slice(1)).toEqual(["user-1", "new-activity-id"]);
  });

  it("still reports imported when the analysis fails", async () => {
    analyseAndSave.mockResolvedValueOnce({ ok: false, reason: "failed" });
    expect(await (await post({ jobId: JOB, activity })).json()).toEqual({
      status: "imported",
      activityId: "new-activity-id",
      olderThanExisting: false,
    });
  });

  it("says when the user already has a run that started later than the imported one", async () => {
    tables.activities = {
      data: [
        {
          id: "later",
          file_sha256: "z".repeat(64),
          garmin_activity_id: null,
          started_at: "2027-01-01T00:00:00Z",
          moving_s: 1,
        },
      ],
      error: null,
    };
    const body = await (await post({ jobId: JOB, activity })).json();
    expect(body).toMatchObject({ status: "imported", olderThanExisting: true });
    expect(calls.activities).toContainEqual(["gt", ["started_at", activity.startedAt]]);
    expect(calls.activities.filter(([m]) => m === "eq")).toEqual([
      ["eq", ["user_id", "user-1"]],
      ["eq", ["user_id", "user-1"]],
    ]);
  });

  it("still reports imported when the later-run check fails", async () => {
    let n = 0;
    from.mockImplementation((table: string) => {
      calls[table] ??= [];
      const later = table === "activities" && ++n === 2;
      const result = later
        ? { data: null, error: { message: "down" } }
        : (tables[table] ?? { data: null, error: null });
      return fakeQuery(result, calls[table]);
    });
    const body = await (await post({ jobId: JOB, activity })).json();
    expect(body).toEqual({
      status: "imported",
      activityId: "new-activity-id",
      olderThanExisting: false,
    });
  });

  it("does not analyse a duplicate or a failed import", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    await post({ jobId: JOB, activity });
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await post({ jobId: JOB, activity });
    expect(analyseAndSave).not.toHaveBeenCalled();
  });

  it("treats a null result from the database function (a lost race) as a duplicate", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await (await post({ jobId: JOB, activity })).json()).toEqual({
      status: "duplicate",
      reason: "already imported",
    });
  });

  it("returns 500 with a generic reason when the database errors, without echoing details", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "secret detail 10.0,10.0" } });
    const res = await post({ jobId: JOB, activity });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ status: "failed", reason: "Could not save the activity" });
  });

  it("never logs the request body or coordinates", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => {}),
    );
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    await post({ jobId: JOB, activity });
    for (const s of spies) {
      expect(JSON.stringify(s.mock.calls)).not.toContain(SHA);
      expect(JSON.stringify(s.mock.calls)).not.toContain("10.0");
      s.mockRestore();
    }
  });
});
