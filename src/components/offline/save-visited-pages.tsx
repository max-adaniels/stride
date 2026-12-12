"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * In-app links move between pages without a full load, so the service worker never sees them.
 * After each such move this tells the worker the address, and it keeps the page for offline
 * reading. The first render is skipped: a full load is kept by the worker itself.
 */
export function SaveVisitedPages() {
  const pathname = usePathname();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    navigator.serviceWorker?.controller?.postMessage({ type: "save", url: window.location.href });
  }, [pathname]);
  return null;
}
