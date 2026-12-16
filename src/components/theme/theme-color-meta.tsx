"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { statusBarColour } from "@/lib/themes";

// The colours from the root layout's viewport.themeColor, in the same order.
const ORIGINAL = ["#f6f4ef", "#101418"];

/** Points the phone's status bar at the active theme's background; Calm keeps its light/dark pair. */
export function ThemeColorMeta() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const colour = statusBarColour(resolvedTheme);
    document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m, i) => {
      m.content = colour ?? ORIGINAL[i] ?? ORIGINAL[0];
    });
  }, [resolvedTheme]);
  return null;
}
