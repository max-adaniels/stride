import type { NormalisedActivity, ParsedActivity, ProfileHints } from "../activity/types";
import { parseFit } from "./fit";
import { parseGpx } from "./gpx";
import { sha256Hex } from "./hash";
import { expandInputs, type ImportItem } from "./inputs";
import { parseTcx } from "./tcx";

export type ImportMethod = "watch_folder" | "zip" | "files";

export type FileResult = {
  file: string;
  status: "imported" | "duplicate" | "failed";
  activityId?: string;
  reason?: string;
  originalSaved?: boolean;
  profileHints?: ProfileHints;
  /** True when the user already had a run that started after this one. */
  olderThanExisting?: boolean;
};

export type ImportSummary = {
  jobId: string;
  total: number;
  imported: number;
  duplicates: number;
  failed: number;
  cancelled: boolean;
};

export interface ImportClient {
  createJob(method: ImportMethod): Promise<string>;
  importActivity(
    jobId: string,
    activity: NormalisedActivity,
  ): Promise<
    | { status: "imported"; activityId: string; olderThanExisting?: boolean }
    | { status: "duplicate"; reason: string }
  >;
  uploadOriginal(sha256: string, ext: "fit" | "gpx" | "tcx", bytes: Uint8Array): Promise<void>;
  finishJob(jobId: string, summary: ImportSummary, results: FileResult[]): Promise<void>;
}

function parseItem(item: Extract<ImportItem, { kind: string }>): ParsedActivity {
  if (item.kind === "fit") return parseFit(item.bytes, item.name);
  const text = new TextDecoder().decode(item.bytes);
  return item.kind === "gpx" ? parseGpx(text, item.name) : parseTcx(text, item.name);
}

async function importOne(
  jobId: string,
  item: ImportItem,
  client: ImportClient,
): Promise<FileResult> {
  if ("error" in item) return { file: item.name, status: "failed", reason: item.error };
  try {
    const parsed = parseItem(item);
    const fileSha256 = await sha256Hex(item.bytes);
    const outcome = await client.importActivity(jobId, { ...parsed, fileSha256 });
    if (outcome.status === "duplicate") {
      return { file: item.name, status: "duplicate", reason: outcome.reason };
    }
    let originalSaved = true;
    try {
      await client.uploadOriginal(fileSha256, item.kind, item.bytes);
    } catch {
      originalSaved = false;
    }
    return {
      file: item.name,
      status: "imported",
      activityId: outcome.activityId,
      originalSaved,
      ...(outcome.olderThanExisting ? { olderThanExisting: true } : {}),
      ...(parsed.profileHints ? { profileHints: parsed.profileHints } : {}),
    };
  } catch (e) {
    return {
      file: item.name,
      status: "failed",
      reason: e instanceof Error ? e.message : "Import failed",
    };
  }
}

/** Import files one at a time (concurrency 1). A failing file never stops the rest; abort stops before the next. */
export async function runImport(args: {
  files: File[];
  method: ImportMethod;
  client: ImportClient;
  onProgress: (p: { processed: number; current: string }) => void;
  onResult: (r: FileResult) => void;
  signal: AbortSignal;
}): Promise<ImportSummary> {
  const { files, method, client, onProgress, onResult, signal } = args;
  const jobId = await client.createJob(method);
  const results: FileResult[] = [];

  for await (const item of expandInputs(files, signal)) {
    if (signal.aborted) break;
    const result = await importOne(jobId, item, client);
    results.push(result);
    onResult(result);
    onProgress({ processed: results.length, current: item.name });
  }

  const count = (s: FileResult["status"]) => results.filter((r) => r.status === s).length;
  const summary: ImportSummary = {
    jobId,
    total: results.length,
    imported: count("imported"),
    duplicates: count("duplicate"),
    failed: count("failed"),
    cancelled: signal.aborted,
  };
  await client.finishJob(jobId, summary, results);
  return summary;
}
