import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HoverProvider, useHover } from "./hover-context";
import { LapsTable } from "./laps-table";
import { SegmentsTable } from "./segments-table";
import { SplitsTable } from "./splits-table";
import { ZoneBar } from "./zone-bar";

const split = (index: number, pace: number, distanceM = 1000) => ({
  split_index: index,
  distance_m: distanceM,
  duration_s: (pace * distanceM) / 1000,
  pace_s_per_km: pace,
  avg_hr: 150,
  avg_cadence_spm: 168,
  elevation_change_m: 2,
});

describe("SplitsTable", () => {
  it("tags exactly one fastest and one slowest split, ignoring a short final split", () => {
    render(
      <SplitsTable splits={[split(1, 330), split(2, 300), split(3, 360), split(4, 200, 120)]} />,
    );
    expect(screen.getAllByText("Fastest")).toHaveLength(1);
    expect(screen.getAllByText("Slowest")).toHaveLength(1);
    const fastestRow = screen.getByText("Fastest").closest("tr")!;
    expect(within(fastestRow).getByText("5:00 /km")).toBeInTheDocument();
  });

  it("does not tag anything with fewer than two full splits", () => {
    render(<SplitsTable splits={[split(1, 330)]} />);
    expect(screen.queryByText("Fastest")).not.toBeInTheDocument();
  });

  it("renders nothing for no splits", () => {
    const { container } = render(<SplitsTable splits={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("gives each row a button that selects its kilometre and toggles", () => {
    function Probe() {
      const { selectedKm } = useHover();
      return <p data-testid="km">{selectedKm === null ? "none" : selectedKm}</p>;
    }
    render(
      <HoverProvider>
        <SplitsTable splits={[split(1, 330), split(2, 300), split(3, 360)]} />
        <Probe />
      </HoverProvider>,
    );
    const two = screen.getByRole("button", { name: "Show km 2 on map" });
    fireEvent.click(two);
    expect(screen.getByTestId("km")).toHaveTextContent("2");
    expect(two).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Show km 1 on map" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByRole("button", { name: "Show km 3 on map" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    fireEvent.click(two);
    expect(screen.getByTestId("km")).toHaveTextContent("none");
  });

  it("keeps Fastest and Slowest as visible text beside the button", () => {
    render(<SplitsTable splits={[split(1, 330), split(2, 300), split(3, 360)]} />);
    const row = screen.getByText("Fastest").closest("tr")!;
    expect(within(row).getByRole("button", { name: "Show km 2 on map" })).toBeInTheDocument();
    expect(screen.getByText("Slowest")).toBeVisible();
  });

  it("selects the partial kilometre for a short final split", () => {
    function Probe() {
      const { selectedKm } = useHover();
      return <p data-testid="km">{selectedKm === null ? "none" : selectedKm}</p>;
    }
    render(
      <HoverProvider>
        <SplitsTable splits={[split(1, 330), split(6, 300, 380)]} />
        <Probe />
      </HoverProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Show final 0.38 km on map" }));
    expect(screen.getByTestId("km")).toHaveTextContent("6");
  });

  it("renders a km with no map data as plain text, not a button", () => {
    render(<SplitsTable splits={[split(1, 330), split(2, 300)]} mapKms={[1]} />);
    expect(screen.getByRole("button", { name: "Show km 1 on map" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show km 2 on map" })).not.toBeInTheDocument();
    const row = screen.getByText("5:00 /km").closest("tr")!;
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    expect(within(row).getByText("2")).toBeInTheDocument();
  });

  it("renders no buttons at all when mapKms is empty", () => {
    render(<SplitsTable splits={[split(1, 330), split(2, 300)]} mapKms={[]} />);
    expect(screen.queryAllByRole("button", { name: /^Show km/ })).toHaveLength(0);
  });
});

describe("ZoneBar", () => {
  const zones = [1, 2, 3, 4, 5].map((n) => ({
    zone: n as 1 | 2 | 3 | 4 | 5,
    label: `Z${n}` as "Z1",
    minBpm: 100 + n * 10,
    maxBpm: 109 + n * 10,
  }));

  it("labels all five zones with times and ranges", () => {
    render(<ZoneBar seconds={[60, 120, 600, 300, 30]} zones={zones} />);
    for (const l of ["Z1", "Z2", "Z3", "Z4", "Z5"]) {
      expect(screen.getAllByText(l).length).toBeGreaterThan(0);
    }
    expect(screen.getByText("10:00")).toBeInTheDocument();
    expect(screen.getByText("110–119 bpm")).toBeInTheDocument();
  });

  it("renders nothing without data or with no time recorded", () => {
    expect(render(<ZoneBar seconds={null} zones={zones} />).container).toBeEmptyDOMElement();
    expect(
      render(<ZoneBar seconds={[0, 0, 0, 0, 0]} zones={zones} />).container,
    ).toBeEmptyDOMElement();
  });

  it("still labels zones when the zone ranges are unknown", () => {
    render(<ZoneBar seconds={[60, 0, 0, 0, 0]} zones={null} />);
    expect(screen.getAllByText("Z1").length).toBeGreaterThan(0);
  });
});

describe("LapsTable and SegmentsTable", () => {
  it("shows lap rows", () => {
    render(
      <LapsTable
        laps={[
          {
            lap_index: 0,
            start_offset_s: 0,
            duration_s: 330,
            distance_m: 1000,
            avg_hr: 150,
            max_hr: 160,
            avg_cadence_spm: 168,
            ascent_m: 3,
          },
        ]}
      />,
    );
    expect(screen.getByText("5:30 /km")).toBeInTheDocument();
  });

  it("labels run and walk segments in text", () => {
    render(
      <SegmentsTable
        segments={[
          {
            segment_index: 0,
            kind: "run",
            start_offset_s: 0,
            duration_s: 120,
            distance_m: 400,
            avg_speed_mps: 3.3,
            avg_hr: 160,
            max_hr: 170,
            avg_cadence_spm: 170,
          },
          {
            segment_index: 1,
            kind: "walk",
            start_offset_s: 120,
            duration_s: 60,
            distance_m: 80,
            avg_speed_mps: 1.3,
            avg_hr: 140,
            max_hr: 150,
            avg_cadence_spm: 110,
          },
        ]}
      />,
    );
    expect(screen.getByText("Run")).toBeInTheDocument();
    expect(screen.getByText("Walk")).toBeInTheDocument();
  });
});
