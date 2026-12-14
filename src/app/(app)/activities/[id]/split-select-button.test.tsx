import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HoverProvider, useHover } from "./hover-context";
import { SplitSelectButton } from "./split-select-button";

function Probe() {
  const { selectedKm } = useHover();
  return <p data-testid="km">{selectedKm === null ? "none" : selectedKm}</p>;
}

describe("SplitSelectButton", () => {
  it("selects its kilometre, marks itself pressed and clears on a second press", () => {
    render(
      <HoverProvider>
        <SplitSelectButton km={2} label="2" />
        <SplitSelectButton km={3} label="3" />
        <Probe />
      </HoverProvider>,
    );
    const two = screen.getByRole("button", { name: "Show km 2 on map" });
    const three = screen.getByRole("button", { name: "Show km 3 on map" });
    expect(two).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(two);
    expect(screen.getByTestId("km")).toHaveTextContent("2");
    expect(two).toHaveAttribute("aria-pressed", "true");
    expect(three).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(three);
    expect(screen.getByTestId("km")).toHaveTextContent("3");
    fireEvent.click(three);
    expect(screen.getByTestId("km")).toHaveTextContent("none");
  });

  it("renders without a provider and is at least 44 px with a focus ring", () => {
    render(<SplitSelectButton km={1} label="1" />);
    const b = screen.getByRole("button", { name: "Show km 1 on map" });
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toContain("min-h-11");
    expect(b.className).toContain("min-w-11");
    expect(b.className).toContain("focus-visible:outline");
    fireEvent.click(b);
  });

  it("names the short last split by its visible distance", () => {
    render(<SplitSelectButton km={6} label="0.38" />);
    // The spoken name includes the visible text (WCAG 2.5.3, label in name).
    expect(screen.getByRole("button", { name: "Show final 0.38 km on map" })).toHaveTextContent(
      "0.38",
    );
  });
});
