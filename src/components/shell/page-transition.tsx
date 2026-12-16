"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { ViewTransition } from "@/components/view-transition";

/**
 * The content area's page change. Keyed by path, so a navigation swaps one "page" boundary for
 * another and runs the theme's page animation (globals.css); a save, refresh or filter change on
 * the same page is only an update, which does not animate the page.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <ViewTransition key={path} name="page" update="none">
      {children}
    </ViewTransition>
  );
}
