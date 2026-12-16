"use client";

import { Check } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { PICKER_THEMES, pickerIdFor, type ThemeId, type ThemeInfo } from "@/lib/themes";
import { centreOf, switchTheme } from "./apply-theme";

type CalmMode = "system" | "light" | "dark";

const CALM_MODES: { value: CalmMode; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const noSubscribe = () => () => {};

const isCalm = (t: ThemeId): t is CalmMode => t === "system" || t === "light" || t === "dark";

/** Cards lean up to 4° toward the pointer, on devices with a fine pointer and motion allowed. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse" || prefersReducedMotion()) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5;
  const y = (e.clientY - r.top) / r.height - 0.5;
  el.style.setProperty("--tilt-x", `${(x * 8).toFixed(2)}deg`);
  el.style.setProperty("--tilt-y", `${(-y * 8).toFixed(2)}deg`);
}
function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.removeProperty("--tilt-x");
  e.currentTarget.style.removeProperty("--tilt-y");
}

/** A small page drawn in the card's own theme: heading, a pace in the display face, a bar. */
function Preview() {
  return (
    <span aria-hidden className="theme-preview block p-3">
      <span className="block rounded-control border-card bg-surface p-2.5 shadow-card">
        <span className="block h-1.5 w-10 rounded-full bg-muted/50" />
        <span className="font-display mt-1.5 block text-xl leading-none text-ink">5:12</span>
        <span className="mt-2 flex items-end gap-1">
          {[40, 70, 55, 90].map((h, i) => (
            <span
              key={i}
              className={`w-2.5 rounded-sm ${i === 3 ? "bg-primary" : "bg-surface-2"}`}
              style={{ height: h / 6 }}
            />
          ))}
        </span>
      </span>
    </span>
  );
}

/**
 * Theme choice for Settings: five radio cards (`name="theme"`, so the form submits the choice),
 * each drawn in its own theme. Calm has its own Auto / Light / Dark choice. Choosing previews the
 * whole page straight away; Save keeps it.
 */
export function ThemePicker({
  value,
  onChange,
}: {
  value: ThemeId;
  onChange: (t: ThemeId) => void;
}) {
  const { setTheme, resolvedTheme } = useTheme();
  const labelId = useId();
  const noForm = useId();
  const [calm, setCalm] = useState<CalmMode>(isCalm(value) ? value : "system");
  const current = pickerIdFor(value);
  const calmValue = isCalm(value) ? value : calm;

  const choose = (t: ThemeId, origin?: { x: number; y: number }) => {
    if (isCalm(t)) setCalm(t);
    onChange(t);
    void switchTheme(t, setTheme, origin);
  };
  // A pointer press reveals from the pointer; the keyboard from the card's centre.
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const originOf = (el: HTMLElement) => {
    const at = pointer.current ?? centreOf(el.closest("[data-theme-card]") ?? el);
    pointer.current = null;
    return at;
  };

  // The server cannot know the system scheme, so Auto draws light until mounted; otherwise the
  // first client render would differ from the server's and the card would stay light.
  const mounted = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  const calmShown: string =
    calmValue === "system" ? (mounted && resolvedTheme === "dark" ? "dark" : "light") : calmValue;

  const card = (t: ThemeInfo) => {
    const submitted: ThemeId = t.id === "calm" ? calmValue : t.id;
    const checked = current === t.id;
    const descId = `${labelId}-${t.id}`;
    return (
      <div
        key={t.id}
        data-theme-card
        data-theme={t.id === "calm" ? calmShown : t.id}
        className="theme-card relative overflow-hidden rounded-card border-card bg-bg text-ink"
        onPointerMove={tilt}
        onPointerLeave={untilt}
      >
        <label
          className="block cursor-pointer"
          onPointerDown={(e) => {
            pointer.current = { x: e.clientX, y: e.clientY };
          }}
        >
          <input
            type="radio"
            name="theme"
            value={submitted}
            checked={checked}
            aria-describedby={descId}
            className="peer sr-only"
            onChange={(e) => choose(submitted, originOf(e.currentTarget))}
          />
          <Preview />
          <span className="flex items-center justify-between gap-2 px-3 pb-3">
            <span className="font-heading text-base">{t.label}</span>
            {checked && <Check aria-hidden size={18} strokeWidth={2.25} className="text-primary" />}
          </span>
          <span id={descId} aria-hidden className="block px-3 pb-3 text-sm text-muted">
            {t.description}
          </span>
        </label>
        {t.id === "calm" && (
          <div
            role="radiogroup"
            aria-label="Calm mode"
            className="mx-3 mb-3 grid grid-cols-3 gap-1 rounded-control bg-surface-2 p-1"
          >
            {CALM_MODES.map((m) => (
              <label key={m.value} className="calm-mode-option relative cursor-pointer">
                {/* Not tied to the form: these only set the theme value submitted above. */}
                <input
                  type="radio"
                  name="calm-mode"
                  form={noForm}
                  value={m.value}
                  checked={current === "calm" && calmValue === m.value}
                  className="peer sr-only"
                  onChange={(e) => choose(m.value, centreOf(e.currentTarget.parentElement!))}
                />
                <span className="block rounded-[calc(var(--r-control)-4px)] px-2 py-1.5 text-center text-sm font-semibold text-muted peer-checked:bg-surface peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-primary">
                  {m.label}
                </span>
              </label>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div>
      <p id={labelId} className="text-sm font-medium">
        Theme
      </p>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className="theme-cards mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
      >
        {PICKER_THEMES.map(card)}
      </div>
    </div>
  );
}
