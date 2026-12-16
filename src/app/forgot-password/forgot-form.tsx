"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckEmail, FormMessage } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/auth/submit-button";
import { Field, inputClass } from "@/components/ui/field";
import { requestPasswordReset, type ForgotState } from "./actions";

export function ForgotForm() {
  const [state, formAction] = useActionState<ForgotState, FormData>(requestPasswordReset, {
    status: "idle",
  });

  if (state.status === "sent") {
    return <CheckEmail>If an account exists for that email, we sent a link.</CheckEmail>;
  }

  return (
    <>
      <form action={formAction} className="mt-4 space-y-3 text-left">
        <p className="text-sm text-muted">
          Enter your email and we&apos;ll send a link to set a new password.
        </p>
        <Field id="email" label="Email">
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            className={inputClass}
          />
        </Field>
        <FormMessage message={state.status === "error" ? state.message : null} />
        <SubmitButton label="Send reset link" busyLabel="Sending…" />
      </form>
      <p className="mt-4 text-sm">
        <Link href="/login" className="underline underline-offset-2">
          Back to sign in
        </Link>
      </p>
    </>
  );
}
