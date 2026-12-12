"use client";

import { useEffect } from "react";

/**
 * Deletes every page Stride kept for offline reading. Rendered on the login page, where every
 * way out of the app ends (sign out, Delete everything, an expired session).
 */
export function ClearSavedPages() {
  useEffect(() => {
    if (typeof caches === "undefined" || !caches) return;
    void caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith("stride-")).map((n) => caches.delete(n))),
      )
      .catch(() => {});
  }, []);
  return null;
}
