"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { buildZip } from "@/lib/data/export-files";
import { collectExport } from "@/lib/data/export-read";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { deleteEverything } from "./data-actions";

function readyText(missing: number): string {
  if (missing === 0) return "Export ready.";
  if (missing === 1)
    return "Export ready. 1 original file could not be added; README.txt lists it.";
  return `Export ready. ${missing} original files could not be added; README.txt lists them.`;
}

/** Saves bytes as a download without leaving the page. */
function save(bytes: Uint8Array, fileName: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  // On the page while clicked, and the URL kept for a while: Firefox and Safari can cancel a
  // download from a detached link or a URL revoked in the same tick.
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** "Export my data" (zip built in the browser) and "Delete everything" (type DELETE). */
export function YourData({ userId, today }: { userId: string; today: string }) {
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const [asking, setAsking] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  async function runExport() {
    setExporting(true);
    try {
      const { files, missing } = await collectExport(
        createSupabaseBrowserClient(),
        userId,
        today,
        setStatus,
      );
      save(buildZip(files), `stride-export-${today}.zip`);
      setStatus(readyText(missing));
    } catch {
      setStatus("Could not export your data. Try again.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Button variant="secondary" onClick={runExport} disabled={exporting}>
          Export my data
        </Button>
        <p role="status" className="mt-2 text-sm text-muted">
          {status}
        </p>
      </div>

      {!asking ? (
        <Button variant="destructive" onClick={() => setAsking(true)}>
          Delete everything
        </Button>
      ) : (
        <form
          aria-label="Delete everything"
          className="rounded-card border border-problem/40 bg-surface-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startDelete(async () => {
              const result = await deleteEverything(word);
              if (result?.error) setError(result.error);
            });
          }}
        >
          <p className="text-sm">
            This deletes all your runs, body entries, settings and original files. Your sign-in
            stays. Type DELETE to confirm.
          </p>
          <label htmlFor="confirm-delete" className="mt-3 block text-sm font-semibold">
            Type DELETE to confirm
          </label>
          <input
            id="confirm-delete"
            autoComplete="off"
            className={`${inputClass} mt-1 max-w-xs`}
            value={word}
            onChange={(e) => setWord(e.target.value)}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={word !== "DELETE" || deleting}>
              {deleting ? "Deleting…" : "Delete everything"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setAsking(false);
                setWord("");
                setError(null);
              }}
              disabled={deleting}
            >
              Cancel
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm text-problem">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
