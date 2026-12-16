// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const SOURCE = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
const ORIGIN = "https://stride.example";

type FakeRequest = { url: string; method: string; mode: string; headers: Headers };
type Handler = (event: Record<string, unknown>) => void;

/** CacheStorage stand-in: cache name → URL → response. */
function fakeCaches() {
  const store = new Map<string, Map<string, Response>>();
  const key = (r: string | FakeRequest) => (typeof r === "string" ? r : r.url);
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const c = store.get(name)!;
    return {
      put: async (r: string | FakeRequest, res: Response) => void c.set(key(r), res),
      match: async (r: string | FakeRequest) => c.get(key(r))?.clone(),
    };
  };
  return {
    store,
    api: {
      open,
      keys: async () => [...store.keys()],
      delete: async (name: string) => store.delete(name),
      match: async (r: string | FakeRequest) => {
        for (const c of store.values()) if (c.has(key(r))) return c.get(key(r))!.clone();
        return undefined;
      },
    },
  };
}

let handlers: Record<string, Handler>;
let caches: ReturnType<typeof fakeCaches>;
let fetchMock: ReturnType<typeof vi.fn>;
let skipWaiting: ReturnType<typeof vi.fn>;
let claim: ReturnType<typeof vi.fn>;

beforeEach(() => {
  handlers = {};
  caches = fakeCaches();
  fetchMock = vi.fn();
  skipWaiting = vi.fn(async () => {});
  claim = vi.fn(async () => {});
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, h: Handler) => (handlers[type] = h),
    skipWaiting,
    clients: { claim },
  };
  new Function("self", "caches", "fetch", "URL", "Response", SOURCE)(
    self,
    caches.api,
    fetchMock,
    URL,
    Response,
  );
});

function req(path: string, over: Partial<FakeRequest> = {}): FakeRequest {
  return {
    url: path.startsWith("http") ? path : ORIGIN + path,
    method: "GET",
    mode: "navigate",
    headers: new Headers(),
    ...over,
  };
}

/** Dispatches a fetch event; resolves to the response, or null when the worker let it pass. */
async function dispatch(request: FakeRequest): Promise<Response | null> {
  let responded: Promise<Response> | null = null;
  const waits: Promise<unknown>[] = [];
  handlers.fetch({
    request,
    respondWith: (p: Promise<Response>) => (responded = p),
    waitUntil: (p: Promise<unknown>) => waits.push(p),
  });
  const res = responded ? await responded : null;
  await Promise.all(waits);
  return res;
}

const page = (body: string, init: ResponseInit = {}) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html" }, ...init });

describe("service worker pages", () => {
  it("serves a page fresh from the network and saves it", async () => {
    fetchMock.mockResolvedValue(page("run 1"));
    const res = await dispatch(req("/activities/1"));
    expect(await res!.text()).toBe("run 1");
    expect(caches.store.get("stride-pages-v1")?.has(ORIGIN + "/activities/1")).toBe(true);
  });

  it("always asks the network first when online", async () => {
    fetchMock.mockResolvedValueOnce(page("old")).mockResolvedValueOnce(page("new"));
    await dispatch(req("/"));
    expect(await (await dispatch(req("/")))!.text()).toBe("new");
  });

  it("serves the saved page when offline", async () => {
    fetchMock.mockResolvedValueOnce(page("dashboard"));
    await dispatch(req("/"));
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await (await dispatch(req("/")))!.text()).toBe("dashboard");
  });

  it("shows the offline page for a page never saved", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    const res = (await dispatch(req("/trends")))!;
    expect(res.status).toBe(503);
    expect(res.headers.get("content-type")).toContain("text/html");
    const html = await res.text();
    expect(html).toContain("You're offline and this page hasn't been saved yet.");
    expect(html).toContain('href="/"');
  });

  it("does not save an error page or a redirect", async () => {
    fetchMock.mockResolvedValueOnce(page("boom", { status: 500 }));
    await dispatch(req("/a"));
    const redirected = page("login");
    Object.defineProperty(redirected, "redirected", { value: true });
    fetchMock.mockResolvedValueOnce(redirected);
    await dispatch(req("/b"));
    expect(caches.store.get("stride-pages-v1")?.size ?? 0).toBe(0);
  });

  it.each([
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/auth/confirm",
    "/auth/signout",
    "/api/activities/import",
    "/import",
  ])("leaves %s to the network untouched", async (path) => {
    expect(await dispatch(req(path))).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("leaves server component requests, posts and other sites untouched", async () => {
    const rsc = req("/activities/1?_rsc=abc", { mode: "cors", headers: new Headers({ RSC: "1" }) });
    expect(await dispatch(rsc)).toBeNull();
    expect(await dispatch(req("/settings", { method: "POST" }))).toBeNull();
    expect(
      await dispatch(req("https://api.maptiler.com/tiles/1.pbf", { mode: "cors" })),
    ).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("service worker static files", () => {
  it("keeps built files and serves them from the phone after the first load", async () => {
    const asset = req("/_next/static/chunks/app.js", { mode: "no-cors" });
    fetchMock.mockResolvedValueOnce(new Response("js"));
    await dispatch(asset);
    expect(await (await dispatch(asset))!.text()).toBe("js");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("service worker lifecycle", () => {
  it("takes over at once when installed", async () => {
    const waits: Promise<unknown>[] = [];
    handlers.install({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect(skipWaiting).toHaveBeenCalled();
  });

  it("removes older Stride caches on activate and leaves others", async () => {
    await caches.api.open("stride-pages-v0");
    await caches.api.open("stride-pages-v1");
    await caches.api.open("someone-else");
    const waits: Promise<unknown>[] = [];
    handlers.activate({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
    expect([...caches.store.keys()].sort()).toEqual(["someone-else", "stride-pages-v1"]);
    expect(claim).toHaveBeenCalled();
  });
});

/** Sends the worker a message as a page would; resolves once its work is done. */
async function message(data: unknown) {
  const waits: Promise<unknown>[] = [];
  handlers.message({ data, waitUntil: (p: Promise<unknown>) => waits.push(p) });
  await Promise.all(waits);
}

describe("service worker saving after in-app links", () => {
  it("saves a page the app moved to without a full load", async () => {
    fetchMock.mockResolvedValue(page("run 7"));
    await message({ type: "save", url: ORIGIN + "/activities/7#map" });
    const kept = caches.store.get("stride-pages-v1")?.get(ORIGIN + "/activities/7");
    expect(await kept!.text()).toBe("run 7");
  });

  it("then serves that page offline", async () => {
    fetchMock.mockResolvedValueOnce(page("run 7"));
    await message({ type: "save", url: ORIGIN + "/activities/7" });
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(await (await dispatch(req("/activities/7")))!.text()).toBe("run 7");
  });

  it.each([
    "/login",
    "/import",
    "/api/x",
    "/activities/7?reveal=1",
    "https://evil.example/activities/7",
    "not a url",
  ])("never saves %s", async (path) => {
    fetchMock.mockResolvedValue(page("x"));
    await message({ type: "save", url: path.startsWith("http") ? path : ORIGIN + path });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(caches.store.get("stride-pages-v1")?.size ?? 0).toBe(0);
  });

  it("does not save a redirect or an error, and survives a failed fetch", async () => {
    const redirected = page("login");
    Object.defineProperty(redirected, "redirected", { value: true });
    fetchMock.mockResolvedValueOnce(redirected).mockRejectedValueOnce(new TypeError("offline"));
    await message({ type: "save", url: ORIGIN + "/a" });
    await message({ type: "save", url: ORIGIN + "/b" });
    expect(caches.store.get("stride-pages-v1")?.size ?? 0).toBe(0);
  });

  it("ignores other messages", async () => {
    await message({ type: "other" });
    await message(null);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("service worker and revealed routes", () => {
  it("never keeps a page showing the full route", async () => {
    fetchMock.mockResolvedValue(page("full route"));
    await dispatch(req("/activities/7?reveal=1"));
    expect(caches.store.get("stride-pages-v1")?.size ?? 0).toBe(0);
  });
});
