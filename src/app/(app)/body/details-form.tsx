"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import type { Sex } from "@/lib/body/types";
import { saveBodyDetails, type BodyState } from "./actions";

/** Height and sex (optional). Saved apart from Settings so neither form overwrites the other. */
export function DetailsForm({ heightCm, sex }: { heightCm: number | null; sex: Sex | null }) {
  const [height, setHeight] = useState(heightCm == null ? "" : String(heightCm));
  const [sexValue, setSexValue] = useState<string>(sex ?? "");
  const [state, formAction, pending] = useActionState<BodyState, FormData>(saveBodyDetails, {
    status: "idle",
  });
  const errors = state.fieldErrors ?? {};

  return (
    <form
      // Submitted by hand, not through the action prop, so React 19 does not reset the form
      // after a save (a controlled select would fall back to its first option).
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      aria-label="Your details"
      className="grid gap-4 sm:grid-cols-2"
    >
      <Field id="height_cm" label="Height (cm)" error={errors.height_cm}>
        <input
          id="height_cm"
          name="height_cm"
          inputMode="decimal"
          className={inputClass}
          value={height}
          onChange={(e) => setHeight(e.target.value)}
          aria-invalid={errors.height_cm ? true : undefined}
        />
      </Field>
      <Field id="sex" label="Sex (optional)" error={errors.sex}>
        <select
          id="sex"
          name="sex"
          className={inputClass}
          value={sexValue}
          onChange={(e) => setSexValue(e.target.value)}
        >
          <option value="">Prefer not to say</option>
          <option value="female">Female</option>
          <option value="male">Male</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <p className="text-sm text-muted sm:col-span-2">
        Sex is only used for estimates and can stay blank.
      </p>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          Save details
        </Button>
        {state.status === "saved" && <p role="status">Saved.</p>}
        {state.status === "error" && !state.fieldErrors && (
          <p role="alert" className="text-problem">
            {state.formError ?? "Could not save. Try again."}
          </p>
        )}
      </div>
    </form>
  );
}
