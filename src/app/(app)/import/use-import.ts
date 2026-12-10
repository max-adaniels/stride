"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FileResult, ImportMethod, ImportSummary } from "@/lib/import/run-import";
import type { WorkerIn, WorkerOut } from "@/lib/import/worker-controller";

export type WorkerLike = {
  postMessage(m: WorkerIn): void;
  terminate(): void;
  onmessage: ((e: MessageEvent<WorkerOut>) => void) | null;
  onerror?: ((e: unknown) => void) | null;
  onmessageerror?: ((e: unknown) => void) | null;
};

export type ImportState = {
  status: "idle" | "running" | "done" | "error";
  processed: number;
  current: string;
  results: FileResult[];
  summary: ImportSummary | null;
  error: string | null;
};

const IDLE: ImportState = {
  status: "idle",
  processed: 0,
  current: "",
  results: [],
  summary: null,
  error: null,
};

const defaultCreateWorker = (): WorkerLike =>
  new Worker(new URL("../../../lib/import/import.worker.ts", import.meta.url), {
    type: "module",
  }) as unknown as WorkerLike;

/** Owns the import Web Worker: start, cancel and the running state. The worker stops when the page unmounts. */
export function useImport(createWorker: () => WorkerLike = defaultCreateWorker) {
  const [state, setState] = useState<ImportState>(IDLE);
  const worker = useRef<WorkerLike | null>(null);

  const stop = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const running = state.status === "running";
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const start = useCallback(
    (files: File[], method: ImportMethod) => {
      stop();
      const w = createWorker();
      worker.current = w;
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === "progress") {
          setState((s) => ({ ...s, processed: m.processed, current: m.current }));
        } else if (m.type === "result") {
          setState((s) => ({ ...s, results: [...s.results, m.result] }));
        } else if (m.type === "done") {
          setState((s) => ({ ...s, status: "done", summary: m.summary }));
          stop();
        } else {
          setState((s) => ({ ...s, status: "error", error: m.message }));
          stop();
        }
      };
      const crashed = () => {
        setState((s) => ({
          ...s,
          status: "error",
          error: "The import stopped unexpectedly. Reload the page and try again.",
        }));
        stop();
      };
      w.onerror = crashed;
      w.onmessageerror = crashed;
      setState({ ...IDLE, status: "running" });
      w.postMessage({ type: "start", files, method });
    },
    [createWorker, stop],
  );

  const cancel = useCallback(() => worker.current?.postMessage({ type: "cancel" }), []);
  const reset = useCallback(() => {
    stop();
    setState(IDLE);
  }, [stop]);

  return { state, start, cancel, reset };
}
