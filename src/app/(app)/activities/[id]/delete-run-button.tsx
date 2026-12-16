"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { deleteActivity } from "./delete-action";

/** Delete with an inline confirmation. The action redirects to the activities list on success. */
export function DeleteRunButton({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (asking) cancelRef.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <Button variant="secondary" onClick={() => setAsking(true)}>
        Delete
      </Button>
    );
  }

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await deleteActivity(id);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div
      role="group"
      aria-label="Delete this run"
      className="enter w-full rounded-card border border-problem/40 bg-surface-2 p-3"
    >
      <p className="text-sm">
        Delete this run? This removes the run, its analysis and its original file. It cannot be
        undone.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="destructive" onClick={confirm} disabled={pending}>
          {pending ? "Deleting…" : "Delete run"}
        </Button>
        <Button
          ref={cancelRef}
          variant="secondary"
          onClick={() => {
            setAsking(false);
            setError(null);
          }}
          disabled={pending}
        >
          Cancel
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-problem">
          {error}
        </p>
      )}
    </div>
  );
}
