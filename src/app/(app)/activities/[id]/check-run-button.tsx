"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

/** Runs the check for one run, then reloads the page so the saved result shows. */
export function CheckRunButton({ activityId, label }: { activityId: string; label: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function check() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/activities/${activityId}/analyse`, { method: "POST" });
      if (!res.ok) throw new Error("check failed");
      router.refresh();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <div>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => void check()}>
        {busy ? "Checking…" : label}
      </Button>
      <p aria-live="polite" className="mt-2 text-sm text-problem">
        {failed ? "Could not check this run. Try again." : ""}
      </p>
    </div>
  );
}
