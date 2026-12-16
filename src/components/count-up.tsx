"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { formatDistanceKm, formatDuration, formatPace } from "@/lib/format";
import { usePrefersReducedMotion } from "@/lib/motion";
import { km } from "@/lib/trends/format";

/** Formats by name, so server components can choose one (functions cannot cross to the client). */
const FORMATS = {
  /** Metres as "8.4 km". */
  km1: km,
  /** Metres as "8.43 km". */
  km2: formatDistanceKm,
  duration: formatDuration,
  /** Seconds per km as "5:42 /km"; zero counts as 0:00 rather than a dash. */
  pace: (s: number) => (s < 1 ? "0:00 /km" : formatPace(s)),
  int: (n: number) => String(Math.round(n)),
} satisfies Record<string, (n: number) => string>;
export type CountFormat = keyof typeof FORMATS;

/** "5:42 /km" becomes "5:42": the number without its trailing unit. */
const numberPart = (s: string) => /^(.*\d)\s\S+$/.exec(s)?.[1] ?? s;

function formatCount(format: CountFormat, part: "all" | "number", n: number): string {
  const s = FORMATS[format](n);
  return part === "number" ? numberPart(s) : s;
}

const noSubscribe = () => () => {};

/**
 * A race-clock number: counts up from zero over `durationMs` when it appears. The text is always
 * the final value (screen readers and copy get it at once, and it sizes the box so nothing moves);
 * while counting it is transparent and the moving digits are drawn over it from `data-count`.
 * Reduced motion, a hard page load and an empty value show the final value straight away.
 */
export function CountUp({
  value,
  format,
  part = "all",
  durationMs = 700,
  fallback = "—",
  className,
}: {
  value: number | null;
  format: CountFormat;
  part?: "all" | "number";
  durationMs?: number;
  fallback?: string;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  // False only while hydrating server HTML: a number already on screen must not jump back to zero.
  const clientRender = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  // Kept from the first render only: true when this number first appeared on the client.
  const [mountedOnClient] = useState(clientRender);
  const valid = value != null && Number.isFinite(value);
  const final = valid ? formatCount(format, part, value) : fallback;
  const animate = valid && value !== 0 && !reduced && mountedOnClient;
  const [count, setCount] = useState<string | null>(() =>
    animate ? formatCount(format, part, 0) : null,
  );

  useEffect(() => {
    if (!animate || value == null) return;
    let raf = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / durationMs);
      if (t >= 1) return setCount(null);
      setCount(formatCount(format, part, value * (1 - (1 - t) ** 4)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, value, durationMs, format, part]);

  // Reduced motion switched on mid-count, or no value: show the final number.
  const shown = animate ? count : null;
  return (
    <span className={`count-up tnum ${className ?? ""}`} data-count={shown ?? undefined}>
      {final}
    </span>
  );
}
