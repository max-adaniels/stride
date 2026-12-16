"use client";

import { Check, Palette } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { saveTheme } from "@/app/(app)/settings/theme-action";
import { PICKER_THEMES, pickerIdFor, themeFor, type ThemeId, type ThemeInfo } from "@/lib/themes";
import { centreOf, switchTheme } from "./apply-theme";

/** The stored value each menu item chooses: Calm follows the device. */
const valueOf = (id: ThemeInfo["id"]): ThemeId => (id === "calm" ? "system" : id);
/** The palette a swatch shows: Calm shows its light look. */
const swatchOf = (id: ThemeInfo["id"]) => (id === "calm" ? "light" : id);

/** Quick theme switch at the foot of the sidebar: a menu button with the five themes. */
export function ThemeMenu() {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const wrapper = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const current = pickerIdFor(themeFor(theme));

  useEffect(() => {
    if (!open) return;
    const start = PICKER_THEMES.findIndex((t) => t.id === current);
    items.current[Math.max(0, start)]?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, current]);

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) button.current?.focus();
  }

  function choose(t: ThemeInfo, e: MouseEvent<HTMLButtonElement>) {
    // A click from the keyboard has no pointer position: reveal from the item itself.
    const origin = e.detail === 0 ? centreOf(e.currentTarget) : { x: e.clientX, y: e.clientY };
    const value = valueOf(t.id);
    close(true);
    void switchTheme(value, setTheme, origin);
    void saveTheme(value);
  }

  function onMenuKey(e: KeyboardEvent<HTMLDivElement>) {
    const list = items.current.filter(Boolean) as HTMLButtonElement[];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const move = (n: number) => list[(n + list.length) % list.length]?.focus();
    if (e.key === "ArrowDown") move(i + 1);
    else if (e.key === "ArrowUp") move(i - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(list.length - 1);
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") return setOpen(false);
    else return;
    e.preventDefault();
  }

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="Theme"
        title="Theme"
        onClick={() => setOpen((o) => !o)}
        className="press flex min-h-11 w-full items-center justify-center gap-3 rounded-control px-3 text-base font-medium text-muted hover:bg-surface-2 hover:text-ink lg:justify-start"
      >
        <Palette aria-hidden size={24} strokeWidth={1.75} />
        <span aria-hidden className="hidden lg:inline">
          Theme
        </span>
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Theme"
          onKeyDown={onMenuKey}
          className="theme-menu card absolute bottom-full left-0 z-50 mb-2 w-56 p-1.5"
        >
          {PICKER_THEMES.map((t, i) => {
            const checked = t.id === current;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={(e) => choose(t, e)}
                className="flex min-h-11 w-full items-center gap-3 rounded-control px-2.5 text-left text-sm font-medium text-ink hover:bg-surface-2 focus-visible:bg-surface-2"
              >
                <span
                  aria-hidden
                  data-theme={swatchOf(t.id)}
                  className="theme-swatch grid size-6 shrink-0 place-items-center rounded-full"
                >
                  <span
                    className="size-2.5 rounded-full"
                    style={{ background: "var(--primary)" }}
                  />
                </span>
                <span className="flex-1">{t.label}</span>
                {checked && (
                  <Check aria-hidden size={16} strokeWidth={2} className="text-primary" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
