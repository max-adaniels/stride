/*
 * Stride's service worker: pages already opened stay readable without a connection.
 *
 * - Pages: network first, so an online visit is always fresh. A good copy is kept on the phone
 *   and served only when the network fails; a page never opened gets a short offline page.
 * - Built files under /_next/static (hashed, never change): served from the phone once kept.
 * - Everything else (sign-in, import, the API, server actions, server component requests,
 *   map tiles, the database) goes to the network untouched.
 *
 * The login page clears every "stride-" cache, so nothing private stays after signing out.
 */
const PAGES = "stride-pages-v1";
const STATIC = "stride-static-v1";
const KEEP = [PAGES, STATIC];

/** Pages that must always come from the network and are never kept. */
const NEVER_KEPT = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/auth",
  "/api",
  "/import",
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline · Stride</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 16px/1.5 system-ui, sans-serif;
    background: #f6f4ef; color: #16191d; }
  main { max-width: 22rem; padding: 1.5rem; text-align: center; }
  a { display: inline-block; margin-top: 1rem; padding: 0.6rem 1rem; border-radius: 10px;
    background: #0b6e69; color: #fff; text-decoration: none; font-weight: 600; }
  @media (prefers-color-scheme: dark) { body { background: #101418; color: #e8eaed; } a { background: #4fc3ba; color: #0b1f1e; } }
</style></head>
<body><main><h1>Stride</h1><p>You're offline and this page hasn't been saved yet.</p><a href="/">Open the Dashboard</a></main></body></html>`;

function neverKept(pathname) {
  return NEVER_KEPT.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** A page of ours that may be kept: same site, not on the never-kept list, not a revealed route. */
function keepable(url) {
  return (
    url.origin === self.location.origin &&
    !neverKept(url.pathname) &&
    !url.searchParams.has("reveal")
  );
}

/** Fetches a page and keeps a good copy; resolves either way. */
async function savePage(href) {
  try {
    const response = await fetch(href);
    if (response.ok && !response.redirected) {
      await caches.open(PAGES).then((c) => c.put(href, response));
    }
  } catch {
    // Offline or unreachable: nothing to keep.
  }
}

// In-app links are client navigations the fetch handler lets pass (RSC requests), so the page
// tells the worker where it went and the worker keeps the full page for offline reading.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "save" || typeof data.url !== "string") return;
  let url;
  try {
    url = new URL(data.url);
  } catch {
    return;
  }
  if (!keepable(url)) return;
  url.hash = "";
  event.waitUntil(savePage(url.href));
});

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith("stride-") && !KEEP.includes(n))
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function page(request, url, event) {
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) {
      const copy = response.clone();
      event.waitUntil(caches.open(PAGES).then((c) => c.put(url, copy)));
    }
    return response;
  } catch {
    const kept = await caches.match(url);
    if (kept) return kept;
    return new Response(OFFLINE_HTML, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
}

async function builtFile(request, event) {
  const kept = await caches.match(request.url);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(STATIC).then((c) => c.put(request.url, copy)));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url, self.location.origin);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(builtFile(request, event));
    return;
  }
  if (request.mode !== "navigate" || request.headers.get("RSC") || !keepable(url)) return;
  url.hash = "";
  event.respondWith(page(request, url.href, event));
});
