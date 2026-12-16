"use client";

import { useTheme } from "next-themes";
import { useActionState, useEffect, useRef, useState } from "react";
import { ThemePicker } from "@/components/theme/theme-picker";
import { ZoneTable } from "@/components/zone-table";
import { Button } from "@/components/ui/button";
import { computeZones, type ZoneMethod } from "@/lib/hr-zones";
import { resolveMaxHr } from "@/lib/profile";
import type { Tables } from "@/lib/supabase/database.types";
import { themeFor, type ThemeId } from "@/lib/themes";
import { saveProfile, type SaveState } from "./actions";
import { RecheckRuns } from "./recheck-runs";

const input =
  "field-input mt-1 h-11 w-full rounded-control border border-border bg-surface px-3 text-base text-ink";
/** The preview only uses whole numbers inside the field limits, so half-typed values show a prompt. */
const toInt = (v: string, min: number, max: number) => {
  const n = v.trim() === "" ? NaN : Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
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
        <p className="field-error mt-1 text-sm text-problem" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function SettingsForm({
  profile,
  now = new Date(),
  totalRuns = 0,
  children,
}: {
  profile: Tables<"profiles"> | null;
  now?: Date;
  totalRuns?: number;
  /** The run-checks status text, shown above the single re-check button. */
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState<SaveState, FormData>(saveProfile, {
    status: "idle",
  });
  const { theme: deviceTheme, setTheme } = useTheme();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? "");
  const [birthYear, setBirthYear] = useState(profile?.birth_year?.toString() ?? "");
  const [maxHr, setMaxHr] = useState(profile?.max_hr?.toString() ?? "");
  const [restingHr, setRestingHr] = useState(profile?.resting_hr?.toString() ?? "");
  const [method, setMethod] = useState<ZoneMethod>(
    (profile?.hr_zone_method as ZoneMethod | undefined) ?? "watch",
  );
  const [units, setUnits] = useState(profile?.units ?? "metric");
  const [timezone, setTimezone] = useState(profile?.timezone ?? "Africa/Johannesburg");
  const [theme, setThemeValue] = useState<ThemeId>(themeFor(profile?.theme));
  // When this device's theme changes (the sidebar quick switch, or the cards themselves), the
  // picker follows it, so a later Save does not write the old theme back to the profile.
  const [seenDevice, setSeenDevice] = useState(deviceTheme);
  if (deviceTheme !== seenDevice) {
    setSeenDevice(deviceTheme);
    if (deviceTheme) setThemeValue(themeFor(deviceTheme));
  }

  // Bring this device's theme in line with the saved one when Settings opens, once per saved
  // value: next-themes hands out a new setTheme after every change, so without the ref a theme
  // being previewed on the cards would snap back to the saved one.
  const synced = useRef<string | null>(null);
  useEffect(() => {
    if (!profile?.theme || synced.current === profile.theme) return;
    synced.current = profile.theme;
    setTheme(profile.theme);
  }, [profile?.theme, setTheme]);

  const timeZones = Intl.supportedValuesOf("timeZone");
  if (!timeZones.includes(timezone)) timeZones.push(timezone);

  const resolved = resolveMaxHr(
    { max_hr: toInt(maxHr, 120, 230), birth_year: toInt(birthYear, 1920, 2020) },
    now,
  );
  const zones =
    resolved.value == null
      ? null
      : computeZones({
          method,
          maxHr: resolved.value,
          restingHr: toInt(restingHr, 30, 100),
          watchBounds: profile?.hr_zone_bounds ?? null,
        });
  const reason =
    resolved.value == null
      ? "Enter your birth year or maximum heart rate to see your zones."
      : "Enter resting heart rate to use heart-rate reserve";
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="mt-4 grid gap-6 md:grid-cols-2">
      <div className="grid content-start gap-4">
        <h2 className="text-lg">Profile</h2>
        <Field id="display_name" label="Display name" error={errors.display_name}>
          <input
            id="display_name"
            name="display_name"
            className={input}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </Field>
        <Field id="birth_year" label="Birth year" error={errors.birth_year}>
          <input
            id="birth_year"
            name="birth_year"
            inputMode="numeric"
            className={input}
            value={birthYear}
            onChange={(e) => setBirthYear(e.target.value)}
          />
        </Field>
        <Field id="max_hr" label="Maximum heart rate" error={errors.max_hr}>
          <input
            id="max_hr"
            name="max_hr"
            inputMode="numeric"
            className={input}
            value={maxHr}
            onChange={(e) => setMaxHr(e.target.value)}
          />
        </Field>
        {resolved.value != null && (
          <p className="-mt-2 text-sm text-muted">
            Using <strong className="text-ink">{resolved.value} bpm</strong>{" "}
            {resolved.source === "estimated" ? "(estimated from birth year)" : "(set by you)"}
          </p>
        )}
        <Field id="resting_hr" label="Resting heart rate" error={errors.resting_hr}>
          <input
            id="resting_hr"
            name="resting_hr"
            inputMode="numeric"
            className={input}
            value={restingHr}
            onChange={(e) => setRestingHr(e.target.value)}
          />
        </Field>
        <Field id="hr_zone_method" label="Zone method" error={errors.hr_zone_method}>
          <select
            id="hr_zone_method"
            name="hr_zone_method"
            className={input}
            value={method}
            onChange={(e) => setMethod(e.target.value as ZoneMethod)}
          >
            <option value="watch">Match my watch</option>
            <option value="reserve">Heart-rate reserve</option>
          </select>
        </Field>
      </div>

      <div className="grid content-start gap-4">
        <h2 className="text-lg">Heart-rate zones</h2>
        <ZoneTable zones={zones} reason={reason} />

        <h2 className="mt-2 text-lg">Preferences</h2>
        <Field id="units" label="Units" error={errors.units}>
          <select
            id="units"
            name="units"
            className={input}
            value={units}
            onChange={(e) => setUnits(e.target.value)}
          >
            <option value="metric">Metric (km)</option>
            <option value="imperial">Imperial (miles)</option>
          </select>
        </Field>
        <Field id="timezone" label="Time zone" error={errors.timezone}>
          <select
            id="timezone"
            name="timezone"
            className={input}
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {timeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="md:col-span-2">
        <ThemePicker value={theme} onChange={setThemeValue} />
        {errors.theme && (
          <p className="field-error mt-1 text-sm text-problem" role="alert">
            {errors.theme}
          </p>
        )}
      </div>

      <div className="md:col-span-2 md:flex md:items-center md:justify-end md:gap-4">
        {state.status === "saved" && (
          <p role="status" className="mb-2 text-sm text-strength md:mb-0">
            Saved
          </p>
        )}
        {state.status === "error" && !state.fieldErrors && (
          <p role="alert" className="mb-2 text-sm text-problem md:mb-0">
            {state.formError ?? "Could not save. Try again."}
          </p>
        )}
        <Button type="submit" className="w-full md:w-auto" disabled={pending}>
          Save
        </Button>
      </div>
      <div className="mt-2 border-t border-border pt-4 md:col-span-2">
        {children}
        <RecheckRuns key={state.savedAt} autoStart={Boolean(state.recheck)} totalRuns={totalRuns} />
      </div>
    </form>
  );
}
