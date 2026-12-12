/** Map tile hosts the browser loads from (MapTiler, with OpenStreetMap when there is no key). */
const MAP_HOSTS = ["https://api.maptiler.com", "https://tile.openstreetmap.org"];

/**
 * Enforced. It ran report-only first; every signed-in page was checked live on 2026-12-12 and the
 * only report (zod's new Function test) is turned off in src/lib/zod.ts. To debug a suspected
 * violation without breaking the page, switch back to "Content-Security-Policy-Report-Only".
 */
export const CSP_HEADER = "Content-Security-Policy";

/** A fresh random nonce for one response. */
export function makeNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** The database origin and its websocket twin, or nothing when it is not configured. */
function databaseOrigins(supabaseUrl: string | undefined): string[] {
  if (!supabaseUrl) return [];
  try {
    const url = new URL(supabaseUrl);
    const ws = url.protocol === "https:" ? "wss:" : "ws:";
    return [url.origin, `${ws}//${url.host}`];
  } catch {
    return [];
  }
}

/**
 * The page's Content-Security-Policy: scripts only with this response's nonce (Next.js adds it
 * to its own scripts), network only to Stride, the database and the map tiles, no framing.
 */
export function contentSecurityPolicy(opts: {
  nonce: string;
  dev: boolean;
  supabaseUrl: string | undefined;
}): string {
  const script = ["'self'", `'nonce-${opts.nonce}'`, "'strict-dynamic'"];
  if (opts.dev) script.push("'unsafe-eval'"); // React's development tools need eval.
  // No upgrade-insecure-requests: Vercel's HSTS already forces HTTPS, and the directive would
  // break the production build served over http for the end-to-end tests.
  return [
    "default-src 'self'",
    `script-src ${script.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${MAP_HOSTS.join(" ")}`,
    "font-src 'self'",
    `connect-src ${["'self'", ...databaseOrigins(opts.supabaseUrl), ...MAP_HOSTS].join(" ")}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
