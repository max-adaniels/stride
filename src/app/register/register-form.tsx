"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckEmail, errorProps, FormMessage } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/auth/submit-button";
import { Field, inputClass } from "@/components/ui/field";
import { register, type RegisterState } from "./actions";

export function RegisterForm() {
  const [state, formAction] = useActionState<RegisterState, FormData>(register, {
    status: "idle",
  });

  if (state.status === "sent") {
    return (
      <CheckEmail>
        We sent a confirmation link to <span className="text-ink">{state.email}</span>.
      </CheckEmail>
    );
  }

  const errors = state.fieldErrors ?? {};
  return (
    <>
      <form action={formAction} className="mt-4 space-y-3 text-left">
        <Field id="email" label="Email" error={errors.email}>
          <input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            defaultValue={state.email}
            className={inputClass}
            {...errorProps("email", errors.email)}
          />
        </Field>
        <Field id="password" label="Password" error={errors.password}>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
            {...errorProps("password", errors.password)}
          />
        </Field>
        <Field id="confirm" label="Confirm password" error={errors.confirm}>
          <input
            id="confirm"
            name="confirm"
            type="password"
            required
            autoComplete="new-password"
            className={inputClass}
            {...errorProps("confirm", errors.confirm)}
          />
        </Field>
        <FormMessage message={state.message} />
        <SubmitButton label="Create account" busyLabel="Creating account…" />
      </form>
      <p className="mt-4 text-sm">
        Already have an account?{" "}
        <Link href="/login" className="underline underline-offset-2">
          Sign in
        </Link>
      </p>
    </>
  );
}
