import {
  runImport,
  type FileResult,
  type ImportClient,
  type ImportMethod,
  type ImportSummary,
} from "./run-import";

export type WorkerIn = { type: "start"; files: File[]; method: ImportMethod } | { type: "cancel" };

export type WorkerOut =
  | { type: "progress"; processed: number; current: string }
  | { type: "result"; result: FileResult }
  | { type: "done"; summary: ImportSummary }
  | { type: "error"; message: string };

/** Message handling for the import Web Worker, kept apart from `self` so it can be tested. */
export function createImportController(post: (m: WorkerOut) => void, client: ImportClient) {
  let abort: AbortController | null = null;
  return {
    async onMessage(msg: WorkerIn): Promise<void> {
      if (msg.type === "cancel") {
        abort?.abort();
        return;
      }
      abort = new AbortController();
      try {
        const summary = await runImport({
          files: msg.files,
          method: msg.method,
          client,
          signal: abort.signal,
          onResult: (result) => post({ type: "result", result }),
          onProgress: (p) => post({ type: "progress", ...p }),
        });
        post({ type: "done", summary });
      } catch (e) {
        post({ type: "error", message: e instanceof Error ? e.message : "Import failed" });
      }
    },
  };
}
