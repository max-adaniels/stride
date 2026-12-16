"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CheckCircle2 } from "lucide-react";
import { CountUp } from "@/components/count-up";
import { Button } from "@/components/ui/button";
import type { ProfileHints } from "@/lib/activity/types";
import type { FileResult, ImportMethod } from "@/lib/import/run-import";
import {
  filterNewFiles,
  listActivityFiles,
  loadHandle,
  loadSeen,
  markSeen,
  pickWatchFolder,
  rememberHandle,
  seenKeysFor,
  supportsDirectoryPicker,
  type DirHandle,
} from "@/lib/import/watch-folder";
import { applyWatchProfile } from "./actions";
import { useImport, type WorkerLike } from "./use-import";
import { WatchCard } from "./watch-card";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}
const noSubscribe = () => () => {};

type Tab = "watch" | "connect" | "files";
const TABS: { id: Tab; label: string }[] = [
  { id: "watch", label: "From my watch (USB)" },
  { id: "connect", label: "From Garmin Connect (zip)" },
  { id: "files", label: "Single files" },
];

const LABEL: Record<FileResult["status"], string> = {
  imported: "Imported",
  duplicate: "Already imported",
  failed: "Failed",
};

function mergeHints(results: FileResult[]): ProfileHints | null {
  const out: ProfileHints = {
    maxHr: null,
    restingHr: null,
    weightKg: null,
    heightCm: null,
    sex: null,
  };
  let any = false;
  for (const r of results) {
    const h = r.profileHints;
    if (!h) continue;
    for (const k of Object.keys(out) as (keyof ProfileHints)[]) {
      if (out[k] == null && h[k] != null) {
        (out as Record<string, unknown>)[k] = h[k];
        any = true;
      }
    }
  }
  return any ? out : null;
}

export function ImportClient({ createWorker }: { createWorker?: () => WorkerLike }) {
  const { state, start, cancel } = useImport(createWorker);
  const [tab, setTab] = useState<Tab>("watch");
  // Assumed online with no folder picker on the server, so the first client render matches.
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
  const canPick = useSyncExternalStore(noSubscribe, supportsDirectoryPicker, () => false);
  const [saved, setSaved] = useState<DirHandle | null>(null);
  const [notice, setNotice] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const watchFiles = useRef<File[]>([]);
  const marked = useRef(false);

  useEffect(() => {
    loadHandle().then(setSaved);
  }, []);

  // Remember imported and duplicate watch-folder files so the next visit only reads new ones.
  useEffect(() => {
    if (state.status === "done" && watchFiles.current.length > 0 && !marked.current) {
      marked.current = true;
      void markSeen(seenKeysFor(watchFiles.current, state.results));
    }
  }, [state.status, state.results]);

  const running = state.status === "running";
  const blocked = !online || running;

  function begin(files: File[], method: ImportMethod) {
    if (files.length === 0 || blocked) return;
    watchFiles.current = method === "watch_folder" ? files : [];
    marked.current = false;
    setDismissed(false);
    setNotice("");
    // A zip's run count is only known once it is opened, so its bar shows movement, not a value.
    setTotal(files.some((f) => /\.zip$/i.test(f.name)) ? null : files.length);
    start(files, method);
  }

  function begin2(files: File[]) {
    const allZips = files.length > 0 && files.every((f) => /\.zip$/i.test(f.name));
    begin(files, allZips ? "zip" : "files");
  }

  async function importFromFolder(handle: DirHandle) {
    try {
      const all = await listActivityFiles(handle);
      const fresh = filterNewFiles(all, await loadSeen());
      if (fresh.length === 0) {
        setNotice("No new runs found in that folder.");
        return;
      }
      begin(fresh, "watch_folder");
    } catch {
      setNotice("Could not read that folder. Choose it again.");
    }
  }

  async function chooseFolder() {
    try {
      const handle = await pickWatchFolder();
      await rememberHandle(handle).catch(() => {});
      setSaved(handle);
      await importFromFolder(handle);
    } catch {
      // The picker was dismissed.
    }
  }

  async function reuseFolder() {
    if (!saved) return;
    const granted = (await saved.requestPermission?.({ mode: "read" })) ?? "granted";
    if (granted !== "granted") return setNotice("Permission to read the folder was not given.");
    await importFromFolder(saved);
  }

  const hints = state.status === "done" && !dismissed ? mergeHints(state.results) : null;
  const importedIds = state.results.filter((r) => r.status === "imported" && r.activityId);
  const s = state.summary;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl">Import</h1>
        <Link href="/activities/new" className="underline">
          Add a run manually
        </Link>
      </div>

      {!online && (
        <p className="card p-3" role="note">
          You are offline. Importing needs a connection.
        </p>
      )}

      <div role="tablist" aria-label="Import method" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="import-panel"
            onClick={() => setTab(t.id)}
            className={`press h-11 rounded-control border px-3 ${tab === t.id ? "border-primary bg-surface" : "border-border"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="import-panel" aria-labelledby={`tab-${tab}`} className="card p-4">
        {tab === "watch" && (
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Using a USB cable, plug in your watch and wait for it to appear as a drive.</li>
              <li>
                Press Choose watch folder and pick the Garmin drive (the folder GARMIN/Activity
                holds your runs).
              </li>
              <li>
                Stride reads only new runs. Your files stay in your browser until they are imported.
              </li>
            </ol>
            {canPick ? (
              <div className="flex flex-wrap gap-2">
                <Button onClick={chooseFolder} disabled={blocked}>
                  Choose watch folder
                </Button>
                {saved && (
                  <Button variant="secondary" onClick={reuseFolder} disabled={blocked}>
                    Import new runs from {saved.name}
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-muted">
                Picking a folder works in Chrome or Edge on a computer. In other browsers, use
                Single files below.
              </p>
            )}
            {notice && <p role="note">{notice}</p>}
          </div>
        )}
        {tab === "connect" && (
          <ol className="list-decimal space-y-1 pl-5">
            <li>In Garmin Connect on the web, open Account, then Data Management.</li>
            <li>Choose Export Your Data to request a full export. Garmin emails you a zip link.</li>
            <li>For a single run, open it and choose Export Original instead.</li>
            <li>Drop the zip below. It is opened in your browser, one run at a time.</li>
          </ol>
        )}
        {tab === "files" && (
          <p>Drop or choose .fit, .gpx or .tcx files (up to 25 MB each), or a zip of them.</p>
        )}
      </div>

      <div
        data-testid="drop-zone"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          begin2(Array.from(e.dataTransfer.files));
        }}
        data-dragging={dragging || undefined}
        className="drop-zone rounded-card border-2 border-dashed border-border p-6 text-center data-[dragging]:border-primary data-[dragging]:bg-surface-2"
      >
        <p className="mb-2">Drop files here</p>
        <label className="inline-flex max-w-full flex-wrap items-center justify-center gap-2">
          <span>Choose files</span>
          <input
            type="file"
            className="max-w-full"
            multiple
            accept=".fit,.gpx,.tcx,.zip"
            disabled={blocked}
            onChange={(e) => {
              begin2(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
        </label>
      </div>

      {running && (
        <div className="space-y-2">
          <div
            role="progressbar"
            aria-label="Import progress"
            aria-valuemin={total == null ? undefined : 0}
            aria-valuemax={total ?? undefined}
            aria-valuenow={total == null ? undefined : Math.min(state.processed, total)}
            className="h-2 overflow-hidden rounded-full bg-surface-2"
          >
            {total == null ? (
              <div className="progress-fill progress-indeterminate h-full w-1/3 bg-primary" />
            ) : (
              <div
                className="progress-fill h-full w-full bg-primary"
                style={{ transform: `scaleX(${Math.min(state.processed, total) / total})` }}
              />
            )}
          </div>
          <p role="status">
            {state.processed} file{state.processed === 1 ? "" : "s"} done
            {state.current ? `, now ${state.current}` : ""}
          </p>
          <Button variant="secondary" onClick={cancel}>
            Cancel
          </Button>
        </div>
      )}

      {state.status === "error" && (
        <p role="alert" className="text-problem">
          Import could not finish: {state.error}
        </p>
      )}

      {state.results.length > 0 && (
        <ul aria-label="Import results" className="card divide-y divide-border">
          {state.results.map((r, i) => (
            <li key={`${r.file}-${i}`} className="p-3">
              <span>{r.file}</span>{" "}
              <span
                className={`inline-flex items-center gap-1 ${r.status === "failed" ? "text-problem" : "text-muted"}`}
              >
                {r.status === "imported" && (
                  <CheckCircle2
                    data-result-icon
                    aria-hidden="true"
                    size={16}
                    strokeWidth={2}
                    className="result-pop text-strength"
                  />
                )}
                {LABEL[r.status]}
              </span>
              {r.status === "failed" && r.reason && (
                <details className="mt-1">
                  <summary className="cursor-pointer">Why?</summary>
                  <p>{r.reason}</p>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      {s && (
        <div data-testid="summary" className="card p-4">
          <p>
            {s.cancelled ? "Cancelled. " : ""}
            <CountUp value={s.imported} format="int" /> imported · {s.duplicates} already imported ·{" "}
            {s.failed} failed
          </p>
          <div className="mt-2 flex flex-wrap gap-3">
            {importedIds.length === 1 && (
              <Link className="underline" href={`/activities/${importedIds[0].activityId}`}>
                View run
              </Link>
            )}
            {importedIds.length > 1 && (
              <Link className="underline" href={`/activities?import=${s.jobId}`}>
                View imported runs
              </Link>
            )}
          </div>
          {state.results.some((r) => r.olderThanExisting) && (
            <p className="mt-2 text-sm text-muted">
              Some imported runs are older than runs you already had. Re-check all runs in{" "}
              <Link className="underline" href="/settings">
                Settings
              </Link>{" "}
              to update comparisons.
            </p>
          )}
        </div>
      )}

      {hints && (
        <WatchCard hints={hints} apply={applyWatchProfile} onClose={() => setDismissed(true)} />
      )}
    </div>
  );
}
