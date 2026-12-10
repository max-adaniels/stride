import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axisWidth, TrendChart } from "./trend-chart";

describe("TrendChart overlay", () => {
  it("adds the overlay to the key and the hidden table, formatted, with gaps as '–'", () => {
    render(
      <TrendChart
        title="Weekly distance"
        kind="bar"
        format="km"
        rows={[
          { label: "23 Nov", km: 12, weight: 72.5 },
          { label: "30 Nov", km: 15, weight: null },
        ]}
        series={[{ key: "km", label: "Distance", colour: "var(--primary)" }]}
        overlay={{ key: "weight", label: "Weight", colour: "var(--muted)", format: "kg" }}
      />,
    );
    expect(screen.getByRole("list", { name: "Key" })).toHaveTextContent("Weight");
    const table = screen.getByRole("table", { name: "Weekly distance" });
    expect(within(table).getByRole("columnheader", { name: "Weight" })).toBeInTheDocument();
    const [, first, second] = within(table).getAllByRole("row");
    expect(first).toHaveTextContent("72.5 kg");
    expect(second).toHaveTextContent("–");
  });

  it("has no overlay column without one", () => {
    render(
      <TrendChart
        title="Weekly distance"
        kind="bar"
        format="km"
        rows={[{ label: "23 Nov", km: 12 }]}
        series={[{ key: "km", label: "Distance", colour: "var(--primary)" }]}
      />,
    );
    const table = screen.getByRole("table", { name: "Weekly distance" });
    expect(within(table).queryByRole("columnheader", { name: "Weight" })).toBeNull();
  });
});

describe("axisWidth", () => {
  it("gives kg labels such as '75.0 kg' room for one line, like the Trends weight axis", () => {
    // Seen live: at 52px, "75.0 kg" broke onto two lines on /body.
    expect(axisWidth("kg")).toBeGreaterThanOrEqual(60);
  });

  it("keeps the other formats at their current width", () => {
    for (const f of ["km", "count", "pace", "hr", "min", "eff"] as const) {
      expect(axisWidth(f)).toBe(52);
    }
  });
});
