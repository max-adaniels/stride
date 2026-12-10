import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";

vi.mock("next/navigation", () => ({ usePathname: () => "/activities/new" }));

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
});
