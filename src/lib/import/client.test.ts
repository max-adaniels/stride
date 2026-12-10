// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const uploadToSignedUrl = vi.fn(async () => ({
  data: {},
  error: null as null | { message: string },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ storage: { from: () => ({ uploadToSignedUrl }) } }),
}));

import { createFetchImportClient } from "./client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("createFetchImportClient", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
    uploadToSignedUrl.mockClear();
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("creates a job and returns its id", async () => {
    fetchMock.mockResolvedValueOnce(json({ jobId: "j1" }));
    expect(await createFetchImportClient().createJob("zip")).toBe("j1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/import-jobs");
    expect(JSON.parse(init.body)).toEqual({ method: "zip" });
  });

  it("uses absolute URLs when given a base, for workers that cannot resolve relative paths", async () => {
    fetchMock.mockResolvedValueOnce(json({ jobId: "j1" }));
    await createFetchImportClient("https://app.test").createJob("zip");
    expect(fetchMock.mock.calls[0][0]).toBe("https://app.test/api/import-jobs");
  });

  it("throws the server's reason when an import is rejected", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: "failed", reason: "Bad distance" }, 400));
    await expect(
      createFetchImportClient().importActivity("j1", { fileSha256: "a".repeat(64) } as never),
    ).rejects.toThrow("Bad distance");
  });

  it("returns duplicate and imported responses unchanged", async () => {
    fetchMock.mockResolvedValueOnce(json({ status: "duplicate", reason: "same file" }));
    expect(await createFetchImportClient().importActivity("j1", {} as never)).toEqual({
      status: "duplicate",
      reason: "same file",
    });
  });

  it("uploads an original through a signed upload url", async () => {
    fetchMock.mockResolvedValueOnce(json({ path: "u/abc.fit", token: "tok" }));
    await createFetchImportClient().uploadOriginal("abc", "fit", new Uint8Array([1, 2]));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ sha256: "abc", ext: "fit" });
    expect(uploadToSignedUrl).toHaveBeenCalledWith(
      "u/abc.fit",
      "tok",
      new Uint8Array([1, 2]),
      expect.anything(),
    );
  });

  it("throws when the storage upload reports an error", async () => {
    fetchMock.mockResolvedValueOnce(json({ path: "p", token: "t" }));
    uploadToSignedUrl.mockResolvedValueOnce({ data: {}, error: { message: "denied" } });
    await expect(
      createFetchImportClient().uploadOriginal("abc", "fit", new Uint8Array()),
    ).rejects.toThrow("denied");
  });

  it("finishes a job without sending profile hints, with cancelled mapped to status", async () => {
    fetchMock.mockResolvedValueOnce(json({ ok: true }));
    await createFetchImportClient().finishJob(
      "j1",
      { jobId: "j1", total: 2, imported: 1, duplicates: 0, failed: 1, cancelled: true },
      [
        {
          file: "a.fit",
          status: "imported",
          activityId: "x",
          profileHints: { maxHr: 199 } as never,
        },
        { file: "b.fit", status: "failed", reason: "bad" },
      ],
    );
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/import-jobs/j1");
    expect(init.method).toBe("PATCH");
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ status: "cancelled", imported: 1, failed: 1, totalFiles: 2 });
    expect(JSON.stringify(body)).not.toContain("199");
  });
});
