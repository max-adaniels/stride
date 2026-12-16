"use client";

import { useHover } from "./hover-context";

/** Selects a kilometre on the route map; pressing it again clears the selection. */
export function SplitSelectButton({ km, label }: { km: number; label: string }) {
  const { selectedKm, setSelectedKm } = useHover();
  const pressed = selectedKm === km;
  return (
    <button
      type="button"
      // The spoken name must contain the visible text: a short last split shows its distance.
      aria-label={label === String(km) ? `Show km ${km} on map` : `Show final ${label} km on map`}
      aria-pressed={pressed}
      onClick={() => setSelectedKm(pressed ? null : km)}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border px-3 font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary ${
        pressed ? "border-primary bg-surface-2 text-primary" : "border-border bg-surface"
      }`}
    >
      {label}
    </button>
  );
}
