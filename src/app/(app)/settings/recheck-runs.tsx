"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type Batch = { processed: number; failed: number; nextAfterId: string | null };

const runs = (n: number) => `${n} ${n === 1 ? "run" : "runs"}`;

/** Re-checks every run in batches, showing progress. Starts by itself with `autoStart`. */
export function RecheckRuns({
  totalRuns,
  autoStart = false,
}: {
  totalRuns: number;
  autoStart?: boolean;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [message, setMessage] = useState("");
  const started = useRef(false);

  async function start() {
    setRunning(true);
    setMessage("");
    let afterId: string | null = null;
    let processed = 0;
    let failed = 0;
    try {
      do {
        const res: Response = await fetch("/api/analysis/recheck", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ afterId }),
        });
        if (!res.ok) throw new Error("recheck failed");
        const batch = (await res.json()) as Batch;
        processed += batch.processed;
        failed += batch.failed;
        afterId = batch.nextAfterId;
        if (afterId) setMessage(`Checked ${processed} of ${totalRuns}`);
      } while (afterId);
      const checked = processed - failed;
      setMessage(
        failed > 0
          ? `Done. ${runs(checked)} checked, ${failed} could not be checked.`
          : `Done. ${runs(checked)} checked.`,
      );
    } catch {
      setMessage("Could not finish re-checking. Try again.");
    }
    setRunning(false);
    router.refresh();
  }

  useEffect(() => {
    if (autoStart && !started.current) {
      started.current = true;
      void start();
    }
    // start only reads props and state setters; it runs once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  return (
    <div className="mt-3">
      <Button type="button" variant="secondary" disabled={running} onClick={() => void start()}>
        Re-check all runs
      </Button>
      <p aria-live="polite" className="mt-2 text-sm text-muted">
        {message}
      </p>
    </div>
  );
}
