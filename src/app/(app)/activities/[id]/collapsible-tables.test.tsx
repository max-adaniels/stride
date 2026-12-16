import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { axe } from "vitest-axe";
import type { SegmentRow } from "@/lib/activities/detail";
import { HoverProvider, useHover } from "./hover-context";
import { LapsTable, lapsSummary } from "./laps-table";
import { SegmentsTable, segmentsSummary } from "./segments-table";
import { SplitsTable, splitsSummary } from "./splits-table";

const split = (index: number, pace: number, distanceM = 1000) => ({
  split_index: index,
  distance_m: distanceM,
  duration_s: (pace * distanceM) / 1000,
  pace_s_per_km: pace,
  avg_hr: 150,
  avg_cadence_spm: 168,
  elevation_change_m: 2,
});

const segment = (index: number, kind: SegmentRow["kind"], durationS: number) => ({
  segment_index: index,
  kind,
  start_offset_s: index * 100,
  duration_s: durationS,
  distance_m: 300,
  avg_speed_mps: 3,
  avg_hr: 150,
  max_hr: 160,
  avg_cadence_spm: 160,
});

const lap = (index: number) => ({
  lap_index: index,
  start_offset_s: index * 300,
  duration_s: 300,
  distance_m: 1000,
  avg_hr: 150,
  max_hr: 160,
  avg_cadence_spm: 165,
  ascent_m: 3,
});

/** The toggle button sits inside the section's h2, so the heading stays in the page outline. */
const toggle = (heading: RegExp) => {
  const button = screen.getByRole("button", { name: heading });
  expect(button.closest("h2")).not.toBeNull();
  return button;
};

describe("collapsible tables", () => {
  it("opens splits by default and shows the summary in the heading", () => {
    render(<SplitsTable splits={[split(1, 330), split(2, 300)]} />);
    const button = toggle(/^Splits/);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveTextContent("2.00 km · fastest 5:00 /km");
    expect(screen.getByRole("region", { name: "Kilometre splits" })).toBeVisible();
  });

  it("closes segments and laps by default, keeping the rows in the page", () => {
    render(
      <>
        <SegmentsTable segments={[segment(0, "run", 300), segment(1, "walk", 100)]} />
        <LapsTable laps={[lap(0), lap(1)]} />
      </>,
    );
    expect(toggle(/^Run and walk segments/)).toHaveAttribute("aria-expanded", "false");
    const laps = toggle(/^Laps/);
    expect(laps).toHaveAttribute("aria-expanded", "false");
    expect(laps).toHaveTextContent("2 laps");
    expect(screen.queryByRole("region", { name: "Laps recorded by the watch" })).toBeNull();
    expect(screen.getByText("Walk")).not.toBeVisible();
  });

  it("toggles a table open and closed, pointing the button at its body", () => {
    render(<LapsTable laps={[lap(0)]} />);
    const button = toggle(/^Laps/);
    const body = document.getElementById(button.getAttribute("aria-controls")!);
    expect(body).not.toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(body).toBeVisible();
    expect(screen.getByRole("region", { name: "Laps recorded by the watch" })).toBeVisible();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(body).not.toBeVisible();
  });

  it("opens and closes by animating the body's grid row between 0fr and 1fr", () => {
    render(<LapsTable laps={[lap(0)]} />);
    const button = toggle(/^Laps/);
    const rows = document.getElementById(button.getAttribute("aria-controls")!)!.parentElement!;
    expect(rows).toHaveClass("grid");
    expect(rows.style.gridTemplateRows).toBe("0fr");
    fireEvent.click(button);
    expect(rows.style.gridTemplateRows).toBe("1fr");
    // The chevron turns from the button's aria-expanded, not from a class set by script.
    const chevron = button.querySelector("svg")!;
    expect(chevron.getAttribute("class")).toContain("group-aria-expanded/disclosure:rotate-180");
    expect(chevron.getAttribute("class")).not.toMatch(/(^| )rotate-180/);
  });
});

describe("collapsible table details", () => {
  it("names the heading by its title alone and gives the summary as a description", () => {
    render(<LapsTable laps={[lap(0), lap(1)]} />);
    expect(screen.getByRole("heading", { name: "Laps" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Laps" })).toHaveAccessibleDescription("2 laps");
  });

  it("clears the selected kilometre when the splits table closes", () => {
    function Probe() {
      const { selectedKm } = useHover();
      return <p data-testid="km">{selectedKm ?? "none"}</p>;
    }
    render(
      <HoverProvider>
        <SplitsTable splits={[split(1, 330), split(2, 300)]} />
        <Probe />
      </HoverProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show km 2 on map" }));
    expect(screen.getByTestId("km")).toHaveTextContent("2");
    fireEvent.click(screen.getByRole("button", { name: "Splits" }));
    expect(screen.getByTestId("km")).toHaveTextContent("none");
  });
});

describe("collapsible tables accessibility", () => {
  it("has no axe violations with every table opened", async () => {
    const { container } = render(
      <HoverProvider>
        <SplitsTable splits={[split(1, 330), split(2, 300)]} />
        <SegmentsTable segments={[segment(0, "run", 300), segment(1, "walk", 100)]} />
        <LapsTable laps={[lap(0), lap(1)]} />
      </HoverProvider>,
    );
    for (const b of screen.getAllByRole("button", { expanded: false })) fireEvent.click(b);
    expect(screen.queryAllByRole("button", { expanded: false })).toHaveLength(0);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("table summaries", () => {
  it("describes splits by total distance and fastest full split", () => {
    expect(splitsSummary([split(1, 330), split(2, 300), split(3, 280, 420)])).toBe(
      "2.42 km · fastest 5:00 /km",
    );
  });

  it("leaves out fastest with fewer than two full splits", () => {
    expect(splitsSummary([split(1, 330)])).toBe("1.00 km");
  });

  it("describes segments by count and share of running time", () => {
    expect(segmentsSummary([segment(0, "run", 300), segment(1, "walk", 100)])).toBe(
      "2 segments · 75% running by time",
    );
    expect(segmentsSummary([segment(0, "run", 60)])).toBe("1 segment · 100% running by time");
  });

  it("leaves out the share when no time was recorded", () => {
    expect(segmentsSummary([segment(0, "run", 0)])).toBe("1 segment");
  });

  it("counts laps with singular and plural", () => {
    expect(lapsSummary([lap(0)])).toBe("1 lap");
    expect(lapsSummary([lap(0), lap(1), lap(2)])).toBe("3 laps");
  });
});
