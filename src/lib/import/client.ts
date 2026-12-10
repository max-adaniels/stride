import { createClient } from "@supabase/supabase-js";
import type { FileResult, ImportClient } from "./run-import";

async function sendRequest(url: string, body: unknown, method = "POST") {
  const res = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const reason = data.reason ?? data.error;
    throw new Error(typeof reason === "string" ? reason : `Request failed (${res.status})`);
  }
  return data;
}

/** Import client that talks to the app's own API routes; usable inside a Web Worker. */
export function createFetchImportClient(baseUrl = ""): ImportClient {
  const send = (path: string, body: unknown, method = "POST") =>
    sendRequest(baseUrl + path, body, method);
  return {
    async createJob(method) {
      const data = await send("/api/import-jobs", { method });
      return data.jobId as string;
    },
    async importActivity(jobId, activity) {
      const data = await send("/api/activities/import", { jobId, activity });
      return data as Awaited<ReturnType<ImportClient["importActivity"]>>;
    },
    async uploadOriginal(sha256, ext, bytes) {
      const { path, token } = (await send("/api/activities/upload-url", { sha256, ext })) as {
        path: string;
        token: string;
      };
      const storage = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      ).storage;
      const { error } = await storage
        .from("fit-originals")
        .uploadToSignedUrl(path, token, bytes, { contentType: "application/octet-stream" });
      if (error) throw new Error(error.message);
    },
    async finishJob(jobId, summary, results) {
      // Profile hints are personal data and are not stored with the job.
      const slim = results.map((r: FileResult) => {
        const { profileHints: _hints, ...rest } = r;
        void _hints;
        return rest;
      });
      await send(
        `/api/import-jobs/${jobId}`,
        {
          status: summary.cancelled ? "cancelled" : "done",
          imported: summary.imported,
          duplicates: summary.duplicates,
          failed: summary.failed,
          totalFiles: summary.total,
          results: slim,
        },
        "PATCH",
      );
    },
  };
}
