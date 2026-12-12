import { act, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClearSavedPages } from "./clear-saved-pages";
import { OfflineBanner } from "./offline-banner";
import { RegisterServiceWorker } from "./register-service-worker";
import { SaveVisitedPages } from "./save-visited-pages";

let mockPath = "/";
vi.mock("next/navigation", () => ({ usePathname: () => mockPath }));

function setController(controller: { postMessage: (m: unknown) => void } | null) {
  Object.defineProperty(window.navigator, "serviceWorker", {
    configurable: true,
    value: { controller, register: vi.fn(async () => ({})) },
  });
}

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => value });
}

afterEach(() => {
  setOnline(true);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("OfflineBanner", () => {
  it("is hidden while online", () => {
    setOnline(true);
    render(<OfflineBanner />);
    expect(screen.queryByText("Offline, showing saved data")).toBeNull();
  });

  it("appears when the connection drops and goes when it returns", () => {
    setOnline(true);
    render(<OfflineBanner />);
    act(() => {
      setOnline(false);
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByRole("status")).toHaveTextContent("Offline, showing saved data");
    act(() => {
      setOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText("Offline, showing saved data")).toBeNull();
  });

  it("shows straight away when opened offline, and passes axe", async () => {
    setOnline(false);
    const { container } = render(<OfflineBanner />);
    expect(screen.getByText("Offline, showing saved data")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("ClearSavedPages", () => {
  it("deletes every Stride cache and nothing else", async () => {
    const del = vi.fn<(name: string) => Promise<boolean>>(async () => true);
    vi.stubGlobal("caches", {
      keys: async () => ["stride-pages-v1", "stride-static-v1", "other"],
      delete: del,
    });
    render(<ClearSavedPages />);
    await vi.waitFor(() => expect(del).toHaveBeenCalledTimes(2));
    expect(del.mock.calls.map((c) => c[0]).sort()).toEqual(["stride-pages-v1", "stride-static-v1"]);
  });

  it("does nothing where the browser has no cache storage", () => {
    vi.stubGlobal("caches", undefined);
    expect(() => render(<ClearSavedPages />)).not.toThrow();
  });
});

describe("RegisterServiceWorker", () => {
  let register: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    register = vi.fn(async () => ({}));
    Object.defineProperty(window.navigator, "serviceWorker", {
      configurable: true,
      value: { register },
    });
  });

  it("registers /sw.js in a production build", async () => {
    vi.stubEnv("NODE_ENV", "production");
    render(<RegisterServiceWorker />);
    await vi.waitFor(() => expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" }));
  });

  it("does not register while developing", async () => {
    vi.stubEnv("NODE_ENV", "development");
    render(<RegisterServiceWorker />);
    await new Promise((r) => setTimeout(r, 10));
    expect(register).not.toHaveBeenCalled();
  });
});

describe("OfflineBanner when the network is unreachable", () => {
  it("shows when a saved page was served even though the phone says it is online", async () => {
    setOnline(true);
    setController({ postMessage: vi.fn() });
    const fetchMock = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<OfflineBanner />);
    expect(await screen.findByText("Offline, showing saved data")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/manifest.webmanifest", { cache: "no-store" });
  });

  it("stays hidden when the server answers", async () => {
    setOnline(true);
    setController({ postMessage: vi.fn() });
    const fetchMock = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    render(<OfflineBanner />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(screen.queryByText("Offline, showing saved data")).toBeNull();
  });

  it("does not check when no saved pages can be served", () => {
    setOnline(true);
    setController(null);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<OfflineBanner />);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("SaveVisitedPages", () => {
  it("asks the worker to keep each page reached by an in-app link", () => {
    const postMessage = vi.fn();
    setController({ postMessage });
    mockPath = "/";
    const { rerender } = render(<SaveVisitedPages />);
    expect(postMessage).not.toHaveBeenCalled();
    mockPath = "/activities/7";
    rerender(<SaveVisitedPages />);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({ type: "save", url: window.location.href });
  });

  it("does nothing without an active worker", () => {
    setController(null);
    mockPath = "/";
    const { rerender } = render(<SaveVisitedPages />);
    mockPath = "/trends";
    expect(() => rerender(<SaveVisitedPages />)).not.toThrow();
  });
});
