import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";

vi.mock("next/navigation", () => ({ usePathname: () => "/activities/new" }));
vi.mock("@/app/(app)/settings/theme-action", () => ({ saveTheme: vi.fn() }));

describe("shell navigation", () => {
  it("tab bar shows five links with Activities current", () => {
    render(<TabBar />);
    const links = within(screen.getByRole("navigation", { name: "Primary" })).getAllByRole("link");
    expect(links).toHaveLength(5);
    expect(screen.getByRole("link", { name: "Activities" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Trends" })).not.toHaveAttribute("aria-current");
    expect(links.some((l) => l.getAttribute("href") === "/body")).toBe(false);
  });

  it("sidebar shows the wordmark and five labels", () => {
    render(<Sidebar />);
    expect(screen.getByText("Stride")).toBeInTheDocument();
    for (const label of ["Dashboard", "Activities", "Import", "Trends", "Settings"]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Activities" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("the active markers carry a view-transition name so they slide between items", () => {
    const { container: side } = render(<Sidebar />);
    const { container: tabs } = render(<TabBar />);
    const sideMarkers = side.querySelectorAll("[data-nav-marker]");
    const tabMarkers = tabs.querySelectorAll("[data-nav-marker]");
    expect(sideMarkers).toHaveLength(1);
    expect(tabMarkers).toHaveLength(1);
    expect(sideMarkers[0].getAttribute("style")).toContain("view-transition-name: nav-marker");
    expect(tabMarkers[0].getAttribute("style")).toContain("view-transition-name: tab-marker");
  });
});
