"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { parseDuration } from "@/lib/manual-activity";
import { saveManualRun, type FormState } from "./actions";

const input =
  "field-input mt-1 h-11 w-full rounded-control border border-border bg-surface px-3 text-base text-ink";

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
        <p className="mt-1 text-sm text-problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function formatPace(distanceKm: string, duration: string): string | null {
  const km = Number(distanceKm);
  const secs = parseDuration(duration);
  if (!(km > 0) || secs == null) return null;
  const perKm = Math.round(secs / km);
  return `${Math.floor(perKm / 60)}:${String(perKm % 60).padStart(2, "0")} /km`;
}

export function NewRunForm({ today }: { today: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveManualRun, {
    status: "idle",
  });
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};
  const [distance, setDistance] = useState("");
  const [duration, setDuration] = useState("");

  // Keep what was typed when the server sends an error back (adjusted during render, so the
  // inputs never show a stale value for a frame).
  const [seenState, setSeenState] = useState(state);
  if (state !== seenState) {
    setSeenState(state);
    if (state.values) {
      setDistance(state.values.distanceKm ?? "");
      setDuration(state.values.duration ?? "");
    }
  }

  const pace = formatPace(distance, duration);

  return (
    <form action={formAction} className="mt-4 space-y-4" noValidate>
      {state.formError && (
        <p role="alert" className="text-problem">
          {state.formError}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="date" label="Date" error={e.date}>
          <input
            id="date"
            name="date"
            type="date"
            max={today}
            defaultValue={v.date ?? today}
            className={input}
          />
        </Field>
        <Field id="time" label="Start time" error={e.time}>
          <input id="time" name="time" type="time" defaultValue={v.time ?? ""} className={input} />
        </Field>
        <Field id="distanceKm" label="Distance (km)" error={e.distanceKm}>
          <input
            id="distanceKm"
            name="distanceKm"
            type="number"
            inputMode="decimal"
            step="any"
            value={distance}
            onChange={(ev) => setDistance(ev.target.value)}
            className={input}
          />
        </Field>
        <Field id="duration" label="Time taken (h:mm:ss)" error={e.duration}>
          <input
            id="duration"
            name="duration"
            type="text"
            inputMode="numeric"
            placeholder="25:00"
            value={duration}
            onChange={(ev) => setDuration(ev.target.value)}
            className={input}
          />
        </Field>
      </div>
      <p data-testid="pace" className="text-muted" aria-live="polite">
        Pace: {pace ?? "enter distance and time"}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="avgHr" label="Average heart rate" error={e.avgHr}>
          <input
            id="avgHr"
            name="avgHr"
            type="number"
            inputMode="numeric"
            defaultValue={v.avgHr ?? ""}
            className={input}
          />
        </Field>
        <Field id="maxHr" label="Maximum heart rate" error={e.maxHr}>
          <input
            id="maxHr"
            name="maxHr"
            type="number"
            inputMode="numeric"
            defaultValue={v.maxHr ?? ""}
            className={input}
          />
        </Field>
        <Field id="cadenceSpm" label="Cadence (steps per minute)" error={e.cadenceSpm}>
          <input
            id="cadenceSpm"
            name="cadenceSpm"
            type="number"
            inputMode="numeric"
            defaultValue={v.cadenceSpm ?? ""}
            className={input}
          />
        </Field>
        <Field id="ascentM" label="Ascent (m)" error={e.ascentM}>
          <input
            id="ascentM"
            name="ascentM"
            type="number"
            inputMode="decimal"
            step="any"
            defaultValue={v.ascentM ?? ""}
            className={input}
          />
        </Field>
        <Field id="runType" label="Run type" error={e.runType}>
          <select id="runType" name="runType" defaultValue={v.runType ?? ""} className={input}>
            <option value="">Not set</option>
            {["easy", "long", "recovery", "tempo", "intervals", "race", "other"].map((t) => (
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
            defaultValue={v.perceivedEffort ?? ""}
            className={input}
          />
        </Field>
      </div>
      <Field id="notes" label="Notes" error={e.notes}>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={v.notes ?? ""}
          className={`${input} h-auto py-2`}
        />
      </Field>
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save run"}
      </Button>
    </form>
  );
}
