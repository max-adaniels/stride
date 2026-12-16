"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { RUN_TYPES } from "@/lib/activities/filters";
import type { FormState } from "../../new/actions";
import { saveActivityEdit } from "./actions";

const input =
  "field-input mt-1 h-11 w-full rounded-control border border-border bg-surface px-3 text-base text-ink";

type EditableActivity = {
  id: string;
  name: string;
  run_type: (typeof RUN_TYPES)[number] | null;
  perceived_effort: number | null;
  notes: string | null;
  source: string;
};

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function EditForm({ activity }: { activity: EditableActivity }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveActivityEdit.bind(null, activity.id),
    { status: "idle" },
  );
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const describedBy = (id: string) => (e[id] ? `${id}-error` : undefined);

  return (
    <form action={formAction} className="mt-4 space-y-4" noValidate>
      {state.formError && (
        <p role="alert" className="text-problem">
          {state.formError}
        </p>
      )}
      <Field id="name" label="Name" error={e.name}>
        <input
          id="name"
          name="name"
          type="text"
          defaultValue={v.name ?? activity.name}
          aria-describedby={describedBy("name")}
          aria-invalid={e.name ? true : undefined}
          className={input}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="runType" label="Run type" error={e.runType}>
          <select
            id="runType"
            name="runType"
            defaultValue={v.runType ?? activity.run_type ?? ""}
            aria-describedby={describedBy("runType")}
            className={input}
          >
            <option value="">Not set</option>
            {RUN_TYPES.map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field id="perceivedEffort" label="Effort (1 to 10)" error={e.perceivedEffort}>
          <input
            id="perceivedEffort"
            name="perceivedEffort"
            type="number"
            inputMode="numeric"
            defaultValue={v.perceivedEffort ?? activity.perceived_effort ?? ""}
            aria-describedby={describedBy("perceivedEffort")}
            aria-invalid={e.perceivedEffort ? true : undefined}
            className={input}
          />
        </Field>
      </div>
      <Field id="notes" label="Notes" error={e.notes}>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={v.notes ?? activity.notes ?? ""}
          aria-describedby={describedBy("notes")}
          aria-invalid={e.notes ? true : undefined}
          className={`${input} h-auto py-2`}
        />
      </Field>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild variant="secondary">
          <Link href={`/activities/${activity.id}`}>Cancel</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
