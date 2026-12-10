"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { sendSignInLink, type SignInState } from "./actions";

const NEUTRAL_ERROR = "We could not send a link to that address";
const EXPIRED =
  "That sign-in link has expired or was already used. Enter your email to get a new one.";

export function LoginForm({ error }: { error?: string | null }) {
  // Changing the key remounts the form, which clears its state ("Use a different email").
  const [attempt, setAttempt] = useState(0);
  return (
    <LoginFormInner
      key={attempt}
      error={attempt === 0 ? error : null}
      onReset={() => setAttempt((a) => a + 1)}
    />
  );
}

function LoginFormInner({ error, onReset }: { error?: string | null; onReset: () => void }) {
  const [state, formAction, pending] = useActionState<SignInState, FormData>(sendSignInLink, {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <div className="mt-4 text-left">
        <h2 className="text-lg">Check your email</h2>
        <p className="mt-2 text-muted">
          We sent a sign-in link to <span className="text-ink">{state.email}</span>. It works once
          and expires soon.
        </p>
        <Button type="button" variant="ghost" className="mt-4 w-full" onClick={onReset}>
          Use a different email
        </Button>
      </div>
    );
  }

  const message =
    state.status === "error" || (state.status === "idle" && error === "not-allowed")
      ? NEUTRAL_ERROR
      : state.status === "idle" && error === "expired"
        ? EXPIRED
        : null;

  return (
    <form action={formAction} className="mt-4 text-left">
      <label htmlFor="email" className="text-sm font-medium">
        Email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        autoComplete="email"
        inputMode="email"
        className="mt-1 h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-ink placeholder:text-muted"
      />
      {message && (
        <p role="alert" className="mt-2 text-sm text-problem">
          {message}
        </p>
      )}
      <Button type="submit" className="mt-4 w-full" disabled={pending} aria-busy={pending}>
        {pending ? (
          <>
            <span
              className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden
            />
            Sending…
          </>
        ) : (
          "Send sign-in link"
        )}
      </Button>
    </form>
  );
}
