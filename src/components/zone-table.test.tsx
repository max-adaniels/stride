import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { computeZones } from "@/lib/hr-zones";
import { ZoneTable } from "./zone-table";

describe("ZoneTable", () => {
  it("shows five rows, Z1 to Z5, each with its bpm range as text", () => {
    const zones = computeZones({ method: "watch", maxHr: 207 });
    render(<ZoneTable zones={zones} />);
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(5);
    const texts = rows.map((r) => r.textContent);
    expect(texts[0]).toContain("Z1");
    expect(texts[0]).toContain("104-123 bpm");
    expect(texts[4]).toContain("Z5");
    expect(texts[4]).toContain("186-207 bpm");
  });

  it("shows the prompt instead of a table when there are no zones", () => {
    render(<ZoneTable zones={null} reason="Enter your birth year or maximum heart rate." />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("Enter your birth year or maximum heart rate.")).toBeInTheDocument();
  });
});
