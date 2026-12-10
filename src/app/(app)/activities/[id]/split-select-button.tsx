"use client";

import { useHover } from "./hover-context";

/** Selects a kilometre on the route map; pressing it again clears the selection. */
export function SplitSelectButton({ km, label }: { km: number; label: string }) {
  const { selectedKm, setSelectedKm } = useHover();
  const pressed = selectedKm === km;
  return (
    <button
      type="button"
      aria-label={`Show km ${km} on map`}
      aria-pressed={pressed}
      onClick={() => setSelectedKm(pressed ? null : km)}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border px-3 font-semibold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-primary ${
        pressed ? "border-primary bg-surface-2 text-primary" : "border-border bg-surface"
      }`}
    >
      {label}
    </button>
  );
}
