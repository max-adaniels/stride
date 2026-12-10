import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import * as axeMatchers from "vitest-axe/matchers";
import { afterEach, expect } from "vitest";

expect.extend(axeMatchers);

// jsdom has no ResizeObserver, which chart containers use to measure themselves.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

// Async form updates can take longer than the 1 s default when the whole suite runs in parallel.
configure({ asyncUtilTimeout: 5000 });

afterEach(cleanup);
