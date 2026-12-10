"use client";

import { Button } from "@/components/ui/button";

export default function ActivitiesError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="rounded-xl border border-border bg-surface p-6 text-center" role="alert">
      <p className="font-semibold">Something went wrong loading this page.</p>
      <p className="mt-1 text-sm text-muted">
        Your data is safe. Check your connection and try again.
      </p>
      <Button variant="secondary" className="mt-4" onClick={reset}>
        Try again
      </Button>
    </section>
  );
}
