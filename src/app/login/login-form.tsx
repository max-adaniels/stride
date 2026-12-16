"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/auth/submit-button";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { resendConfirmation, signIn, type ResendState, type SignInState } from "./actions";

const EXPIRED = "That link has expired or was already used.";

export function LoginForm({ error }: { error?: string | null }) {
  const [state, formAction] = useActionState<SignInState, FormData>(signIn, { status: "idle" });
  const message =
    state.status === "error"
      ? state.message
      : state.status === "idle" && error === "expired"
        ? EXPIRED
        : null;

  return (
    <>
      <form action={formAction} className="mt-4 space-y-3 text-left">
        <Field id="email" label="Email">
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            defaultValue={state.email}
            className={inputClass}
          />
        </Field>
        <Field id="password" label="Password">
          <input
            id="password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            className={inputClass}
          />
        </Field>
        <FormMessage message={message} />
        <SubmitButton label="Sign in" busyLabel="Signing in…" />
      </form>
      {state.status === "unconfirmed" && state.email && <Unconfirmed email={state.email} />}
      <div className="mt-4 flex justify-between text-sm">
        <Link href="/forgot-password" className="underline underline-offset-2">
          Forgot password?
        </Link>
        <Link href="/register" className="underline underline-offset-2">
          Create an account
        </Link>
      </div>
    </>
  );
}

function Unconfirmed({ email }: { email: string }) {
  const [state, formAction, pending] = useActionState<ResendState, FormData>(resendConfirmation, {
    status: "idle",
  });
  return (
    <form action={formAction} className="mt-4 rounded-control border border-border p-3 text-left">
      <p role="alert" className="text-sm">
        Confirm your email first. Check your inbox for the link.
      </p>
      <input type="hidden" name="email" value={email} />
      {state.status === "sent" ? (
        <p role="status" className="mt-2 text-sm text-muted">
          Sent. Check your email.
        </p>
      ) : (
        <Button type="submit" variant="ghost" className="mt-2 w-full" disabled={pending}>
          Resend confirmation email
        </Button>
      )}
      <FormMessage message={state.status === "error" ? state.message : null} />
    </form>
  );
}
