"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ProfileHints } from "@/lib/activity/types";
import type { ApplyResult } from "./actions";

function describe(h: ProfileHints): string {
  const parts: string[] = [];
  if (h.maxHr != null) parts.push(`maximum heart rate ${h.maxHr}`);
  if (h.restingHr != null) parts.push(`resting ${h.restingHr}`);
  if (h.weightKg != null) parts.push(`weight ${h.weightKg} kg`);
  if (h.heightCm != null) parts.push(`height ${h.heightCm} cm`);
  return parts.join(", ");
}

/** Values found in a watch file. They are only offered here; nothing is saved unless the owner presses Use. */
export function WatchCard({
  hints,
  apply,
  onClose,
}: {
  hints: ProfileHints;
  apply: (h: ProfileHints) => Promise<ApplyResult>;
  onClose: () => void;
}) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  async function use() {
    setState("saving");
    const result = await apply(hints);
    if (result.ok) setState("saved");
    else {
      setError(result.error);
      setState("error");
    }
  }

  return (
    <div data-testid="watch-card" className="mt-4 rounded-xl border border-border bg-surface-2 p-4">
      <h2 className="text-lg">Your watch says</h2>
      <p className="mt-1">{describe(hints)}.</p>
      {hints.weightKg != null && (
        <p className="mt-1 text-sm text-muted">
          Weight is shown for reference and is not saved yet.
        </p>
      )}
      {state === "saved" ? (
        <p className="mt-3" role="status">
          Saved to your settings.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={use} disabled={state === "saving"}>
            Use these
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={state === "saving"}>
            Not now
          </Button>
        </div>
      )}
      {state === "error" && (
        <p className="mt-2 text-sm text-problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
