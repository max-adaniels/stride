import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MapControls } from "./map-controls";

describe("MapControls", () => {
  it("is a labelled radio group and reports changes", () => {
    const onChange = vi.fn();
    render(
      <MapControls mode="plain" onModeChange={onChange} hasHr arrows onArrowsChange={() => {}} />,
    );
    expect(screen.getByRole("radiogroup", { name: "Colour route by" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Pace" }));
    expect(onChange).toHaveBeenCalledWith("pace");
  });

  it("disables heart rate with a reason when it was not recorded", () => {
    render(
      <MapControls
        mode="plain"
        onModeChange={() => {}}
        hasHr={false}
        arrows
        onArrowsChange={() => {}}
      />,
    );
    expect(screen.getByRole("radio", { name: "Heart rate" })).toBeDisabled();
    expect(screen.getByText("No heart rate recorded")).toBeInTheDocument();
  });

  it("shows a legend that follows the mode", () => {
    const base = { onModeChange: () => {}, hasHr: true, arrows: true, onArrowsChange: () => {} };
    const { rerender } = render(<MapControls mode="pace" {...base} />);
    expect(screen.getByText("Slower")).toBeInTheDocument();
    expect(screen.getByText("Faster")).toBeInTheDocument();
    rerender(<MapControls mode="hr" {...base} />);
    for (const z of ["Z1", "Z2", "Z3", "Z4", "Z5"]) expect(screen.getByText(z)).toBeInTheDocument();
    expect(screen.queryByText("Slower")).not.toBeInTheDocument();
  });

  it("offers Over time with a Start to Finish legend", () => {
    const base = { onModeChange: () => {}, hasHr: true, arrows: true, onArrowsChange: () => {} };
    const { rerender } = render(<MapControls mode="plain" {...base} />);
    expect(screen.getByRole("radio", { name: "Over time" })).toBeInTheDocument();
    expect(screen.queryByText("Start")).not.toBeInTheDocument();
    rerender(<MapControls mode="time" {...base} />);
    expect(screen.getByText("Start")).toBeInTheDocument();
    expect(screen.getByText("Finish")).toBeInTheDocument();
    expect(screen.queryByText("Slower")).not.toBeInTheDocument();
  });

  it("shows a live chip with a Show whole route button only when a km is selected", () => {
    const base = { mode: "plain" as const, onModeChange: () => {}, hasHr: true, arrows: true };
    const onClear = vi.fn();
    const { rerender } = render(
      <MapControls
        {...base}
        onArrowsChange={() => {}}
        selectedKm={null}
        onClearSelection={onClear}
      />,
    );
    expect(screen.queryByText("Showing km 2 only")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show whole route" })).not.toBeInTheDocument();
    rerender(
      <MapControls {...base} onArrowsChange={() => {}} selectedKm={2} onClearSelection={onClear} />,
    );
    const chip = screen.getByText("Showing km 2 only");
    expect(chip.closest("[aria-live='polite']")).not.toBeNull();
    const btn = screen.getByRole("button", { name: "Show whole route" });
    expect(btn.className).toContain("min-h-11");
    fireEvent.click(btn);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it("keeps the live region mounted while nothing is selected", () => {
    const { container } = render(
      <MapControls mode="plain" onModeChange={() => {}} hasHr arrows onArrowsChange={() => {}} />,
    );
    expect(container.querySelector("[aria-live='polite']")).not.toBeNull();
  });

  it("has a checked direction arrows checkbox that reports changes", () => {
    const onArrows = vi.fn();
    render(
      <MapControls mode="plain" onModeChange={() => {}} hasHr arrows onArrowsChange={onArrows} />,
    );
    const box = screen.getByRole("checkbox", { name: "Show direction arrows" });
    expect(box).toBeChecked();
    fireEvent.click(box);
    expect(onArrows).toHaveBeenCalledWith(false);
  });
});
