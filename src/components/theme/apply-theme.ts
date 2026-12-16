"use client";

import { withViewTransition } from "@/lib/motion";
import { resolveTheme, type ThemeId } from "@/lib/themes";

/**
 * Switches the theme with the circle reveal from `origin`. next-themes applies its attribute in
 * an effect, after the browser has taken its "new" snapshot, so the attribute is set here first.
 */
export function switchTheme(
  theme: ThemeId,
  setTheme: (t: string) => void,
  origin?: { x: number; y: number },
): Promise<void> {
  return withViewTransition(
    () => {
      const systemDark =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches;
      document.documentElement.setAttribute("data-theme", resolveTheme(theme, systemDark));
      setTheme(theme);
    },
    { kind: "theme", origin },
  );
}

/** The centre of an element, for a reveal started from the keyboard. */
export function centreOf(el: Element): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
