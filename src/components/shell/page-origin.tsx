"use client";

import { useEffect } from "react";

/**
 * Remembers where a link was pressed, relative to the page area, so Night run's headlamp can
 * reveal the next page from that point. Without a recent press (the back button, say) the
 * reveal starts from the top centre.
 */
export function PageOrigin() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const html = document.documentElement;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("a[href]")) return;
      const page = document.querySelector("[data-page]");
      if (!page) return;
      const r = page.getBoundingClientRect();
      html.style.setProperty("--hl-x", `${e.clientX - r.left}px`);
      html.style.setProperty("--hl-y", `${e.clientY - r.top}px`);
      clearTimeout(timer);
      timer = setTimeout(() => {
        html.style.removeProperty("--hl-x");
        html.style.removeProperty("--hl-y");
      }, 2000);
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", onDown);
      clearTimeout(timer);
    };
  }, []);
  return null;
}
