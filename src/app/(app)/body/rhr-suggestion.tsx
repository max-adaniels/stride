"use client";

import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { RecheckRuns } from "../settings/recheck-runs";
import { acceptRestingHr } from "./actions";

const keyFor = (userId: string) => `stride:rhr-dismissed:${userId}`;
const noSubscribe = () => () => {};

/**
 * Offers a newer logged resting heart rate for Settings. Nothing changes until the owner accepts;
 * "Not now" hides it until a newer reading arrives.
 */
export function RhrSuggestion({
  userId,
  suggestion,
}: {
  userId: string;
  /** Null once Settings already matches; the card still shows a re-check it started. */
  suggestion: { entryId: string; value: number } | null;
}) {
  // Kept after accepting, because the refreshed page then has no suggestion to pass.
  const [accepted, setAccepted] = useState<{ value: number; totalRuns: number } | null>(null);
  const entryId = suggestion?.entryId ?? null;
  // The dismissed reading lives in localStorage. Undefined on the server and the first client
  // render, so both match. "Not now" also hides that reading at once through `dismissedNow`;
  // a newer reading still shows.
  const dismissedId = useSyncExternalStore(
    noSubscribe,
    () => localStorage.getItem(keyFor(userId)),
    () => undefined,
  );
  const [dismissedNow, setDismissedNow] = useState<string | null>(null);
  const hidden =
    dismissedId === undefined
      ? null
      : entryId == null || dismissedId === entryId || dismissedNow === entryId;
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");

  if (accepted) {
    return (
      <section
        aria-label="Resting heart rate suggestion"
        className="rounded-xl border border-border bg-surface-2 p-4"
      >
        <p role="status">Resting heart rate set to {accepted.value} bpm.</p>
        <div className="mt-3">
          <RecheckRuns totalRuns={accepted.totalRuns} autoStart />
        </div>
      </section>
    );
  }
  if (hidden !== false || !suggestion) return null;
  const { value } = suggestion;

  async function accept() {
    setState("saving");
    const result = await acceptRestingHr(value);
    if (result.ok) setAccepted({ value, totalRuns: result.totalRuns });
    else setState("error");
  }

  function dismiss() {
    localStorage.setItem(keyFor(userId), entryId!);
    setDismissedNow(entryId);
  }

  return (
    <section
      aria-label="Resting heart rate suggestion"
      className="rounded-xl border border-border bg-surface-2 p-4"
    >
      <p className="font-semibold">Use {value} bpm as your resting heart rate?</p>
      <p className="mt-1 text-sm text-muted">
        It is your latest logged reading. Heart-rate zones and run checks use it.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={accept} disabled={state === "saving"}>
          Use {value} bpm
        </Button>
        <Button variant="secondary" onClick={dismiss} disabled={state === "saving"}>
          Not now
        </Button>
      </div>
      {state === "error" && (
        <p role="alert" className="mt-2 text-problem">
          Could not save it. Try again.
        </p>
      )}
    </section>
  );
}
