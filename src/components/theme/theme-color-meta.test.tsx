import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const theme = vi.hoisted(() => ({ resolved: "light" as string | undefined }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: theme.resolved }) }));

import { ThemeColorMeta } from "./theme-color-meta";

function metas() {
  return [...document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
}

describe("ThemeColorMeta", () => {
  beforeEach(() => {
    document.head.innerHTML =
      '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f6f4ef">' +
      '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#101418">';
  });
  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("sets both status-bar tags to the theme's background", () => {
    theme.resolved = "race";
    render(<ThemeColorMeta />);
    expect(metas().map((m) => m.content)).toEqual(["#F4F4F1", "#F4F4F1"]);
  });

  it("puts the light and dark colours back for Calm", () => {
    theme.resolved = "race";
    const { rerender } = render(<ThemeColorMeta />);
    theme.resolved = "light";
    rerender(<ThemeColorMeta />);
    expect(metas().map((m) => m.content)).toEqual(["#f6f4ef", "#101418"]);
  });
});
