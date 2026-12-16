"use client";

import { useSyncExternalStore } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(REDUCE).matches
    : false;
}

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener?.("change", onChange);
  return () => mq.removeEventListener?.("change", onChange);
}

/** True when the person asked for less motion. The server render assumes motion is fine. */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/** Recharts props that draw a line or bar series in over 600 ms, or complete at once. */
export function drawIn(reduced: boolean) {
  return {
    isAnimationActive: !reduced,
    animationDuration: 600,
    animationEasing: "ease-out" as const,
  };
}

/**
 * Calls `onFrame` once a frame with eased progress (0 first, exactly 1 last) over `ms`, then
 * `done`. Under Reduce Motion it calls `onFrame(1)` and `done` at once. Returns a cancel function.
 */
export function animateFrames(
  ms: number,
  onFrame: (progress: number) => void,
  done?: () => void,
): () => void {
  if (prefersReducedMotion()) {
    onFrame(1);
    done?.();
    return () => {};
  }
  let raf = 0;
  let start: number | null = null;
  const tick = (now: number) => {
    start ??= now;
    const t = Math.min(1, (now - start) / ms);
    onFrame(t === 1 ? 1 : 1 - (1 - t) ** 3);
    if (t < 1) raf = requestAnimationFrame(tick);
    else done?.();
  };
  onFrame(0);
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

type Transition = {
  finished: Promise<unknown>;
  ready?: Promise<unknown>;
  skipTransition?: () => void;
};
type TransitionDoc = Document & {
  startViewTransition?: (update: () => void) => Transition;
  activeViewTransition?: Transition | null;
};

let latest = 0;

/**
 * Runs `update` inside a browser view transition. With Reduce Motion on, or in a browser
 * without view transitions, it runs `update` straight away. `html[data-vt]` names the kind
 * while it runs, so page-change rules stay out of a theme change; `--vt-x`/`--vt-y` hold the
 * point the reveal grows from.
 */
export async function withViewTransition(
  update: () => void,
  opts: { kind?: "theme" | "page"; origin?: { x: number; y: number } } = {},
): Promise<void> {
  const doc = document as TransitionDoc;
  if (prefersReducedMotion() || typeof doc.startViewTransition !== "function") {
    update();
    return;
  }
  // A transition still running (a page change, say) is finished at once, so two never overlap.
  doc.activeViewTransition?.skipTransition?.();

  const html = doc.documentElement;
  const id = ++latest;
  html.setAttribute("data-vt", opts.kind ?? "page");
  if (opts.origin) {
    html.style.setProperty("--vt-x", `${opts.origin.x}px`);
    html.style.setProperty("--vt-y", `${opts.origin.y}px`);
  }
  try {
    const t = doc.startViewTransition.call(doc, update);
    // `ready` rejects when the transition is skipped; that is expected, not an error.
    t.ready?.catch(() => {});
    await t.finished;
  } catch {
    // An aborted or skipped transition still applied its update.
  } finally {
    if (id === latest) html.removeAttribute("data-vt");
  }
}
