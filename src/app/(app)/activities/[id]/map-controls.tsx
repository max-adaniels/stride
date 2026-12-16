"use client";

import { PACE_RAMP, PROGRESS_STOPS, ZONE_COLOURS, type ColourMode } from "@/lib/map/colour-route";

const OPTIONS: { mode: ColourMode; label: string }[] = [
  { mode: "plain", label: "Plain" },
  { mode: "pace", label: "Pace" },
  { mode: "hr", label: "Heart rate" },
  { mode: "time", label: "Over time" },
];

export function MapControls({
  mode,
  onModeChange,
  hasHr,
  arrows,
  onArrowsChange,
  selectedKm = null,
  onClearSelection,
}: {
  mode: ColourMode;
  onModeChange: (mode: ColourMode) => void;
  hasHr: boolean;
  arrows: boolean;
  onArrowsChange: (on: boolean) => void;
  selectedKm?: number | null;
  onClearSelection?: () => void;
}) {
  return (
    <div className="space-y-3">
      <div aria-live="polite">
        {selectedKm != null && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-primary">
              {`Showing km ${selectedKm} only`}
            </span>
            <button
              type="button"
              onClick={onClearSelection}
              className="press min-h-11 min-w-11 rounded-control border border-border bg-surface px-4 text-base font-medium focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Show whole route
            </button>
          </div>
        )}
      </div>
      <div role="radiogroup" aria-label="Colour route by" className="flex flex-wrap gap-2">
        {OPTIONS.map(({ mode: m, label }) => {
          const disabled = m === "hr" && !hasHr;
          return (
            <label
              key={m}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-4 text-base font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${
                mode === m ? "border-primary bg-surface-2 text-primary" : "border-border bg-surface"
              } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="route-colour"
                value={m}
                checked={mode === m}
                disabled={disabled}
                onChange={() => onModeChange(m)}
                className="sr-only"
              />
              {label}
            </label>
          );
        })}
      </div>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2 text-base font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
        <input
          type="checkbox"
          checked={arrows}
          onChange={(e) => onArrowsChange(e.target.checked)}
          className="size-5 accent-primary"
        />
        Show direction arrows
      </label>
      {!hasHr && <p className="text-sm text-muted">No heart rate recorded</p>}

      {mode === "pace" && (
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>Slower</span>
          <div aria-hidden className="flex h-3 w-40 overflow-hidden rounded-full">
            {PACE_RAMP.map((c) => (
              <div key={c} className="flex-1" style={{ background: c }} />
            ))}
          </div>
          <span>Faster</span>
        </div>
      )}
      {mode === "time" && (
        <div className="flex items-center gap-2 text-sm text-muted">
          <span>Start</span>
          <div
            aria-hidden
            className="h-3 w-40 rounded-full"
            style={{ background: `linear-gradient(to right, ${PROGRESS_STOPS.join(", ")})` }}
          />
          <span>Finish</span>
        </div>
      )}
      {mode === "hr" && (
        <ul className="flex flex-wrap gap-3 text-sm">
          {([1, 2, 3, 4, 5] as const).map((z) => (
            <li key={z} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-3 rounded-sm"
                style={{ background: ZONE_COLOURS[z] }}
              />
              <span>{`Z${z}`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
