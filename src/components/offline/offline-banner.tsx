"use client";

import { WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * A bar across the top while there is no connection, so saved pages are never taken as current.
 * A phone on Wi-Fi with no internet still says it is online, yet the worker serves saved pages;
 * so when a worker is active, one small request on load checks the server can be reached.
 */
export function OfflineBanner() {
  const offline = useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  );
  const [unreachable, setUnreachable] = useState(false);
  useEffect(() => {
    if (!navigator.onLine || !navigator.serviceWorker?.controller) return;
    let live = true;
    fetch("/manifest.webmanifest", { cache: "no-store" }).then(
      () => live && setUnreachable(false),
      () => live && setUnreachable(true),
    );
    const reset = () => setUnreachable(false);
    window.addEventListener("online", reset);
    return () => {
      live = false;
      window.removeEventListener("online", reset);
    };
  }, []);
  if (!offline && !unreachable) return null;
  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-border bg-surface-2 px-4 py-2 text-sm font-medium"
    >
      <WifiOff aria-hidden size={16} strokeWidth={1.75} />
      Offline, showing saved data
    </div>
  );
}
