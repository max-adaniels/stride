"use client";

import { startTransition, useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import type { BodyEntry } from "@/lib/body/types";
import { saveMeasurement, type BodyState } from "./actions";

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

/**
 * Adds a measurement, or edits `entry`. Inputs are controlled so a failed save keeps what was
 * typed; after an add the form clears for the next entry.
 */
export function MeasurementForm({
  today,
  entry,
  onDone,
}: {
  today: string;
  entry?: BodyEntry;
  /** Called after a successful save or on Cancel, when editing. */
  onDone?: () => void;
}) {
  const editing = entry != null;
  const initial = {
    measured_on: entry?.measuredOn ?? today,
    weight_kg: text(entry?.weightKg),
    body_fat_pct: text(entry?.bodyFatPct),
    resting_hr: text(entry?.restingHr),
    note: entry?.note ?? "",
  };
  const [values, setValues] = useState(initial);
  const [state, formAction, pending] = useActionState<BodyState, FormData>(saveMeasurement, {
    status: "idle",
  });
  const errors = state.fieldErrors ?? {};
  const label = editing ? "Edit measurement" : "Add measurement";
  const idFor = (name: string) => `${editing ? `edit-${entry.id}` : "add"}-${name}`;

  // After a new save, the add form starts fresh but keeps its date (adjusted during render).
  const [seenSave, setSeenSave] = useState(state.savedAt);
  if (state.savedAt !== seenSave) {
    setSeenSave(state.savedAt);
    if (state.status === "saved" && !editing) {
      setValues({ ...initial, measured_on: values.measured_on });
    }
  }

  // The edit form closes after a save; that changes the parent, so it runs after render.
  useEffect(() => {
    if (state.status === "saved" && editing) onDone?.();
    // Only react to a new save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  const bind = (name: keyof typeof values) => ({
    id: idFor(name),
    name,
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [name]: e.target.value })),
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${idFor(name)}-error` : undefined,
  });

  return (
    <form
      // Submitted by hand, not through the action prop, so React 19 does not reset the form
      // after a save (a controlled select would fall back to its first option).
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      aria-label={label}
      className="grid gap-4 sm:grid-cols-2"
    >
      <input type="hidden" name="id" value={entry?.id ?? ""} />
      <Field id={idFor("measured_on")} label="Date" error={errors.measured_on}>
        <input type="date" max={today} required className={inputClass} {...bind("measured_on")} />
      </Field>
      <Field id={idFor("weight_kg")} label="Weight (kg)" error={errors.weight_kg}>
        <input inputMode="decimal" required className={inputClass} {...bind("weight_kg")} />
      </Field>
      <Field id={idFor("body_fat_pct")} label="Body fat (%) (optional)" error={errors.body_fat_pct}>
        <input inputMode="decimal" className={inputClass} {...bind("body_fat_pct")} />
      </Field>
      <Field
        id={idFor("resting_hr")}
        label="Resting heart rate (optional)"
        error={errors.resting_hr}
      >
        <input inputMode="numeric" className={inputClass} {...bind("resting_hr")} />
      </Field>
      <div className="sm:col-span-2">
        <Field id={idFor("note")} label="Note (optional)" error={errors.note}>
          <input maxLength={500} className={inputClass} {...bind("note")} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {editing ? "Save changes" : "Add measurement"}
        </Button>
        {editing && (
          <Button type="button" variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        )}
        {state.status === "saved" && !editing && <p role="status">Saved.</p>}
        {state.status === "error" && !state.fieldErrors && (
          <p role="alert" className="text-problem">
            {state.formError ?? "Could not save. Try again."}
          </p>
        )}
      </div>
    </form>
  );
}
