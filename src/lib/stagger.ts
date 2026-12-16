import type { CSSProperties } from "react";

/** Inline style giving a `.stagger` child or `.reveal` item its step, capped at the twelfth. */
export function step(i: number): CSSProperties {
  return { "--i": Math.min(i, 11) } as CSSProperties;
}
