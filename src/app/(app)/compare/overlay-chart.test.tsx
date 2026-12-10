import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { OverlayChart } from "./overlay-chart";

const a = {
  name: "Run one",
  splits: [
    { km: 1, paceSPerKm: 350 },
    { km: 2, paceSPerKm: 345 },
    { km: 3, paceSPerKm: 340 },
  ],
};
const b = {
  name: "Run two",
  splits: [
    { km: 1, paceSPerKm: 360 },
    { km: 2, paceSPerKm: 355 },
  ],
};

describe("OverlayChart", () => {
  it("draws one pace line per run against km", () => {
    render(<OverlayChart a={a} b={b} />);
    expect(screen.getByRole("img", { name: "Pace per km, both runs" })).toBeInTheDocument();
    const legend = screen.getByRole("list", { name: "Lines" });
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((l) => l.textContent),
    ).toEqual(["Run one", "Run two"]);
  });

  it("lists every km up to the longer run in a hidden table, the shorter run ending early", () => {
    render(<OverlayChart a={a} b={b} />);
    const table = screen.getByRole("table", { name: "Pace per km" });
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((c) => c.textContent),
    ).toEqual(["km", "Run one", "Run two"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual([
      "15:50 /km6:00 /km",
      "25:45 /km5:55 /km",
      "35:40 /km–",
    ]);
  });

  it("says when a run has no splits", () => {
    render(<OverlayChart a={a} b={{ name: "Treadmill", splits: [] }} />);
    expect(screen.getByText("No splits recorded for Treadmill")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Pace per km, both runs" })).toBeInTheDocument();
  });

  it("draws nothing but the notes when neither run has splits", () => {
    render(<OverlayChart a={{ name: "X", splits: [] }} b={{ name: "Y", splits: [] }} />);
    expect(screen.getByText("No splits recorded for X")).toBeInTheDocument();
    expect(screen.getByText("No splits recorded for Y")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<OverlayChart a={a} b={b} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
