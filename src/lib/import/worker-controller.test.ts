// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { ImportClient } from "./run-import";
import { createImportController, type WorkerOut } from "./worker-controller";

const GPX = `<gpx><trk><trkseg>
<trkpt lat="-26.2" lon="28.0"><time>2026-11-07T16:00:00Z</time></trkpt>
<trkpt lat="-26.1991" lon="28.0"><time>2026-11-07T16:00:20Z</time></trkpt>
</trkseg></trk></gpx>`;

const client: ImportClient = {
  createJob: async () => "job-1",
  importActivity: async () => ({ status: "imported", activityId: "a1" }),
  uploadOriginal: async () => {},
  finishJob: async () => {},
};

describe("createImportController", () => {
  it("posts progress, each result and a final done message", async () => {
    const out: WorkerOut[] = [];
    const ctl = createImportController((m) => out.push(m), client);
    await ctl.onMessage({ type: "start", method: "files", files: [new File([GPX], "a.gpx")] });
    expect(out.map((m) => m.type)).toEqual(["result", "progress", "done"]);
    const done = out.at(-1);
    expect(done).toMatchObject({ type: "done", summary: { imported: 1, jobId: "job-1" } });
  });

  it("posts an error when the job cannot be created", async () => {
    const out: WorkerOut[] = [];
    const ctl = createImportController((m) => out.push(m), {
      ...client,
      createJob: async () => {
        throw new Error("offline");
      },
    });
    await ctl.onMessage({ type: "start", method: "files", files: [] });
    expect(out).toEqual([{ type: "error", message: "offline" }]);
  });

  it("cancel aborts the running import", async () => {
    const out: WorkerOut[] = [];
    const ctl = createImportController((m) => out.push(m), client);
    const files = [new File([GPX], "a.gpx"), new File([GPX + " "], "b.gpx")];
    const running = ctl.onMessage({ type: "start", method: "files", files });
    await ctl.onMessage({ type: "cancel" });
    await running;
    expect(out.at(-1)).toMatchObject({ type: "done", summary: { cancelled: true } });
  });
});
