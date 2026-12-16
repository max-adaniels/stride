"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** A full-width submit button that shows a spinner and `busyLabel` while its form is pending. */
export function SubmitButton({ label, busyLabel }: { label: string; busyLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="mt-4 w-full" disabled={pending} aria-busy={pending}>
      {pending ? (
        <>
          <span
            className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
            aria-hidden
          />
          {busyLabel}
        </>
      ) : (
        label
      )}
    </Button>
  );
}
