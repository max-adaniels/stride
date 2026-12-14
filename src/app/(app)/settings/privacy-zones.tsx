"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import type { PrivacyZone } from "@/lib/map/privacy";
import { addZone, deleteZone, type ZoneState } from "./zone-actions";
import { ZoneMap } from "./zone-map";

/** A typed coordinate, or null while the field is blank or not a number. */
function parse(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function ZoneItem({ zone }: { zone: PrivacyZone }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-2">
      <span>
        {zone.label} · {zone.radiusM} m
      </span>
      <Button
        type="button"
        variant="secondary"
        aria-label={`Delete ${zone.label}`}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await deleteZone(zone.id);
            setError(r.error ?? null);
          })
        }
      >
        Delete
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-problem">
          {error}
        </p>
      )}
    </li>
  );
}

/** Lists the owner's privacy zones and adds new ones by clicking a map or typing coordinates. */
export function PrivacyZones({
  zones,
  center,
}: {
  zones: PrivacyZone[];
  center: [number, number] | null;
}) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("300");
  const [label, setLabel] = useState("Home");
  const [state, formAction, pending] = useActionState<ZoneState, FormData>(addZone, {
    status: "idle",
  });
  const errors = state.fieldErrors ?? {};

  // After each save, start a fresh zone (adjusted during render).
  const [seenSave, setSeenSave] = useState(state.savedAt);
  if (state.savedAt !== seenSave) {
    setSeenSave(state.savedAt);
    if (state.status === "saved") {
      setLat("");
      setLng("");
      setRadius("300");
      setLabel("Home");
    }
  }

  const dLat = parse(lat);
  const dLng = parse(lng);
  const dRadius = parse(radius);
  const draft =
    dLat != null && dLng != null && dRadius != null
      ? { lat: dLat, lng: dLng, radiusM: dRadius }
      : null;

  return (
    <div>
      <p className="text-sm text-muted">
        Parts of a route inside a zone are hidden on maps and route pictures.
      </p>
      {zones.length === 0 ? (
        <p className="mt-3">No privacy zones yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {zones.map((z) => (
            <ZoneItem key={z.id} zone={z} />
          ))}
        </ul>
      )}

      <form
        // Submitted by hand, not through the action prop, so React 19 does not reset the
        // typed values after a failed save.
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          startTransition(() => formAction(data));
        }}
        aria-label="Add a privacy zone"
        noValidate
        className="mt-4"
      >
        <p className="mb-2 text-sm text-muted">
          Click the map to place the centre, or type the coordinates.
        </p>
        <ZoneMap
          center={center}
          zones={zones}
          draft={draft}
          onPick={(pLat, pLng) => {
            setLat(pLat.toFixed(6));
            setLng(pLng.toFixed(6));
          }}
        />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field id="zone-lat" label="Latitude" error={errors.lat}>
            <input
              id="zone-lat"
              name="lat"
              inputMode="decimal"
              className={inputClass}
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              aria-invalid={errors.lat ? true : undefined}
            />
          </Field>
          <Field id="zone-lng" label="Longitude" error={errors.lng}>
            <input
              id="zone-lng"
              name="lng"
              inputMode="decimal"
              className={inputClass}
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              aria-invalid={errors.lng ? true : undefined}
            />
          </Field>
          <Field id="zone-radius" label="Radius (m)" error={errors.radius_m}>
            <input
              id="zone-radius"
              name="radius_m"
              type="number"
              min={100}
              max={1000}
              className={inputClass}
              value={radius}
              onChange={(e) => setRadius(e.target.value)}
              aria-invalid={errors.radius_m ? true : undefined}
            />
          </Field>
          <Field id="zone-label" label="Label" error={errors.label}>
            <input
              id="zone-label"
              name="label"
              maxLength={40}
              className={inputClass}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-invalid={errors.label ? true : undefined}
            />
          </Field>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary" disabled={pending}>
            Save zone
          </Button>
          {state.status === "saved" && <p role="status">Zone saved.</p>}
          {state.formError && (
            <p role="alert" className="text-problem">
              {state.formError}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
