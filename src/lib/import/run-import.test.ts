// @vitest-environment node
import { zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { buildFitFile } from "../../../tests/fixtures/build-fit";
import type { NormalisedActivity } from "../activity/types";
import { runImport, type FileResult, type ImportClient, type ImportSummary } from "./run-import";

const GPX = `<gpx><trk><trkseg>
<trkpt lat="-26.2" lon="28.0"><time>2026-11-07T16:00:00Z</time></trkpt>
<trkpt lat="-26.1991" lon="28.0"><time>2026-11-07T16:00:20Z</time></trkpt>
</trkseg></trk></gpx>`;

function fakeClient(opts: { duplicateSha?: Set<string>; uploadFails?: boolean } = {}) {
  const calls = {
    activities: [] as NormalisedActivity[],
    uploads: [] as string[],
    finished: null as { summary: ImportSummary; results: FileResult[] } | null,
  };
  const client: ImportClient = {
    createJob: async () => "job-1",
    importActivity: async (_job, a) => {
      calls.activities.push(a);
      if (opts.duplicateSha?.has(a.fileSha256)) return { status: "duplicate", reason: "same file" };
      return { status: "imported", activityId: `act-${calls.activities.length}` };
    },
    uploadOriginal: async (sha) => {
      if (opts.uploadFails) throw new Error("storage down");
      calls.uploads.push(sha);
    },
    finishJob: async (_id, summary, results) => {
      calls.finished = { summary, results };
    },
  };
  return { client, calls };
}

const f = (name: string, data: Uint8Array | string) =>
  new File([typeof data === "string" ? new TextEncoder().encode(data) : (data as BlobPart)], name);

async function run(
  files: File[],
  client: ImportClient,
  extra: Partial<Parameters<typeof runImport>[0]> = {},
) {
  const results: FileResult[] = [];
  const progress: number[] = [];
  const signal = extra.signal ?? new AbortController().signal;
  const summary = await runImport({
    files,
    method: "files",
    client,
    signal,
    onProgress: (p) => progress.push(p.processed),
    onResult: (r) => results.push(r),
    ...extra,
  });
  return { summary, results, progress };
}

describe("runImport", () => {
  it("imports good files, fails a corrupt one alone, and uploads originals", async () => {
    const { client, calls } = fakeClient();
    const { summary, results } = await run(
      [f("1_ACTIVITY.fit", buildFitFile()), f("broken.fit", "garbage"), f("run.gpx", GPX)],
      client,
    );
    expect(summary).toMatchObject({
      jobId: "job-1",
      total: 3,
      imported: 2,
      duplicates: 0,
      failed: 1,
      cancelled: false,
    });
    expect(results.map((r) => r.status)).toEqual(["imported", "failed", "imported"]);
    expect(results[1].reason).toBe("Not a valid FIT file");
    expect(results[0].originalSaved).toBe(true);
    expect(calls.uploads).toHaveLength(2);
    expect(calls.activities[0].garminActivityId).toBe(1);
    expect(calls.activities[0].fileSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(calls.finished?.results).toHaveLength(3);
  });

  it("counts a duplicate response as duplicate and does not upload", async () => {
    const { client, calls } = fakeClient();
    const first = await run([f("a.gpx", GPX)], client);
    const sha = calls.activities[0].fileSha256;
    const again = fakeClient({ duplicateSha: new Set([sha]) });
    const { summary, results } = await run([f("a.gpx", GPX)], again.client);
    expect(first.summary.imported).toBe(1);
    expect(summary).toMatchObject({ imported: 0, duplicates: 1 });
    expect(results[0]).toMatchObject({ status: "duplicate", reason: "same file" });
    expect(again.calls.uploads).toHaveLength(0);
  });

  it("passes on whether an imported run is older than runs already saved", async () => {
    const { client } = fakeClient();
    client.importActivity = async () => ({
      status: "imported",
      activityId: "act-1",
      olderThanExisting: true,
    });
    const { results } = await run([f("a.gpx", GPX)], client);
    expect(results[0]).toMatchObject({ status: "imported", olderThanExisting: true });
  });

  it("keeps the run imported when the original cannot be saved", async () => {
    const { client } = fakeClient({ uploadFails: true });
    const { results, summary } = await run([f("a.gpx", GPX)], client);
    expect(summary.imported).toBe(1);
    expect(results[0]).toMatchObject({ status: "imported", originalSaved: false });
  });

  it("turns a client error into a failed result with its reason", async () => {
    const { client } = fakeClient();
    client.importActivity = async () => {
      throw new Error("Server said no");
    };
    const { results } = await run([f("a.gpx", GPX)], client);
    expect(results[0]).toMatchObject({ status: "failed", reason: "Server said no" });
  });

  it("offers watch profile values on imported files only", async () => {
    const { client } = fakeClient();
    const { results } = await run([f("1_ACTIVITY.fit", buildFitFile())], client);
    expect(results[0].profileHints).toMatchObject({ maxHr: 200, restingHr: 60 });
  });

  it("stops before the next file when cancelled and marks the summary cancelled", async () => {
    const { client, calls } = fakeClient();
    const ctl = new AbortController();
    const original = client.importActivity;
    client.importActivity = async (jobId, activity) => {
      const outcome = await original(jobId, activity);
      ctl.abort(); // the owner presses Cancel while the first file is importing
      return outcome;
    };
    const { summary, results } = await run(
      [f("a.gpx", GPX), f("b.gpx", GPX + " "), f("c.gpx", GPX + "  ")],
      client,
      { signal: ctl.signal },
    );
    expect(results).toHaveLength(1);
    expect(summary.cancelled).toBe(true);
    expect(calls.finished?.summary.cancelled).toBe(true);
  });

  it("reports progress for each of 300 zipped files", async () => {
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i < 300; i++)
      entries[`${i}.gpx`] = new TextEncoder().encode(GPX + " ".repeat(i));
    const { client } = fakeClient();
    const { progress, summary } = await run([f("big.zip", zipSync(entries))], client);
    expect(progress).toHaveLength(300);
    expect(progress.at(-1)).toBe(300);
    expect(summary.imported).toBe(300);
  });
});
