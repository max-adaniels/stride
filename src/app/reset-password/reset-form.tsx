"use client";

import { useActionState } from "react";
import { errorProps, FormMessage } from "@/components/auth/auth-card";
import { SubmitButton } from "@/components/auth/submit-button";
import { Field, inputClass } from "@/components/ui/field";
import { updatePassword, type ResetState } from "./actions";

export function ResetForm() {
  const [state, formAction] = useActionState<ResetState, FormData>(updatePassword, {
    status: "idle",
  });
  const errors = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="mt-4 space-y-3 text-left">
      <Field id="password" label="New password" error={errors.password}>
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
      <SubmitButton label="Save password" busyLabel="Saving…" />
    </form>
  );
}
