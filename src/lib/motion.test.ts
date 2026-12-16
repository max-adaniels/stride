import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { animateFrames, prefersReducedMotion, withViewTransition } from "./motion";

// A loose view of document, so tests can add and remove view-transition support.
const doc = document as unknown as {
  startViewTransition?: unknown;
  activeViewTransition?: unknown;
};

function setReducedMotion(on: boolean) {
  window.matchMedia = vi.fn((q: string) => ({
    matches: on && q.includes("reduce"),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function fakeTransition() {
  let resolve!: () => void;
  const finished = new Promise<void>((r) => (resolve = r));
  const start = vi.fn((update: () => void) => {
    update();
    return { finished, ready: Promise.resolve(), skipTransition: vi.fn() };
  });
  return { start, finish: () => resolve() };
}

beforeEach(() => setReducedMotion(false));
afterEach(() => {
  delete doc.startViewTransition;
  delete doc.activeViewTransition;
  document.documentElement.removeAttribute("data-vt");
});

describe("animateFrames", () => {
  beforeEach(() =>
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] }),
  );
  afterEach(() => vi.useRealTimers());

  it("calls back with eased progress from 0 to exactly 1, then once done", () => {
    const seen: number[] = [];
    const done = vi.fn();
    animateFrames(600, (p) => seen.push(p), done);
    vi.advanceTimersByTime(700);
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(1);
    expect(seen.every((p, i) => i === 0 || p >= seen[i - 1])).toBe(true);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("jumps straight to the end under reduced motion", () => {
    setReducedMotion(true);
    const seen: number[] = [];
    const done = vi.fn();
    animateFrames(600, (p) => seen.push(p), done);
    expect(seen).toEqual([1]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("stops when cancelled", () => {
    const seen: number[] = [];
    const cancel = animateFrames(600, (p) => seen.push(p));
    cancel();
    vi.advanceTimersByTime(700);
    expect(seen).toEqual([0]);
  });
});

describe("withViewTransition", () => {
  it("runs the update straight away when the browser has no view transitions", async () => {
    const fn = vi.fn();
    const p = withViewTransition(fn, { kind: "theme" });
    expect(fn).toHaveBeenCalledTimes(1);
    await p;
    expect(document.documentElement.hasAttribute("data-vt")).toBe(false);
  });

  it("marks the html element while a theme transition runs, then clears it", async () => {
    const t = fakeTransition();
    doc.startViewTransition = t.start;
    const fn = vi.fn();
    const p = withViewTransition(fn, { kind: "theme", origin: { x: 10, y: 20 } });
    expect(t.start).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(document.documentElement.getAttribute("data-vt")).toBe("theme");
    expect(document.documentElement.style.getPropertyValue("--vt-x")).toBe("10px");
    expect(document.documentElement.style.getPropertyValue("--vt-y")).toBe("20px");
    t.finish();
    await p;
    expect(document.documentElement.hasAttribute("data-vt")).toBe(false);
  });

  it("skips the transition under reduced motion", async () => {
    setReducedMotion(true);
    const t = fakeTransition();
    doc.startViewTransition = t.start;
    const fn = vi.fn();
    await withViewTransition(fn, { kind: "theme" });
    expect(t.start).not.toHaveBeenCalled();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(prefersReducedMotion()).toBe(true);
  });

  it("skips a transition that is still running before starting a new one", async () => {
    const running = { skipTransition: vi.fn() };
    doc.activeViewTransition = running;
    const t = fakeTransition();
    doc.startViewTransition = t.start;
    const p = withViewTransition(vi.fn(), { kind: "theme" });
    expect(running.skipTransition).toHaveBeenCalledTimes(1);
    t.finish();
    await p;
  });

  it("still applies the update when the transition fails", async () => {
    doc.startViewTransition = vi.fn((update: () => void) => {
      update();
      return {
        finished: Promise.reject(new Error("aborted")),
        ready: Promise.reject(new Error("aborted")),
        skipTransition: vi.fn(),
      };
    });
    const fn = vi.fn();
    await withViewTransition(fn, { kind: "theme" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(document.documentElement.hasAttribute("data-vt")).toBe(false);
  });
});
