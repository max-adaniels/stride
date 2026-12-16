"use client";

import { usePrefersReducedMotion } from "@/lib/motion";
import type { FlameSize } from "@/lib/trends/streak";

const HEIGHT: Record<Exclude<FlameSize, "none">, number> = { small: 20, medium: 28, large: 36 };

/**
 * A decorative flame that grows with this week's runs; the run count is always in text beside it.
 * It grows in once, then flickers slowly; under Reduce Motion it stays still.
 */
export function StreakFlame({ size }: { size: FlameSize }) {
  const reduced = usePrefersReducedMotion();
  if (size === "none") return null;
  const h = HEIGHT[size];
  return (
    <svg
      data-size={size}
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 24 32"
      width={(h * 24) / 32}
      height={h}
      className={`shrink-0 text-watch${reduced ? "" : " flame-grow flicker"}`}
    >
      <path
        fill="currentColor"
        d="M12 1c1 5 6 8 6 15a6 6 0 0 1-12 0c0-3 1.5-5 3-6.5C9 12 10 14 11.5 14 10 9 11 5 12 1Z"
      />
      <path
        fill="currentColor"
        opacity="0.45"
        d="M12 31c-5.5 0-9-3.8-9-8.6 0-3.5 1.8-6 3.8-8 0 3 1.4 5 3.2 5.4C9 16 10.5 12.5 12.5 10c.5 3.5 5.5 6.3 5.5 11.8 0 5-2.8 9.2-6 9.2Z"
      />
    </svg>
  );
}
