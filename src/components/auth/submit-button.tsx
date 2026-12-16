"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** A full-width submit button that shows a spinner while its form is pending; `busyLabel` is its name then. */
export function SubmitButton({ label, busyLabel }: { label: string; busyLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="mt-4 w-full" pending={pending}>
      {pending ? busyLabel : label}
    </Button>
  );
}
