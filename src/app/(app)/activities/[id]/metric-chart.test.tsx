import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ChartPoint } from "@/lib/charts/series";
import { HoverProvider } from "./hover-context";
import { MetricChart } from "./metric-chart";
import { RunCharts } from "./run-charts";

const pt = (distM: number, over: Partial<ChartPoint> = {}): ChartPoint => ({
  distM,
  t: distM / 3,
  pace: 330,
  hr: 150,
  alt: 1500,
  cad: 168,
  lat: null,
  lng: null,
  ...over,
});

const points = [pt(0, { pace: 310 }), pt(1000, { pace: 365 }), pt(2000), pt(3000, { pace: null })];

function renderChart(ui: React.ReactElement) {
  return render(<HoverProvider>{ui}</HoverProvider>);
}

describe("MetricChart", () => {
  it("has an accessible name and a hidden text summary", () => {
    renderChart(<MetricChart metric="pace" label="Pace" unit="/km" points={points} walking={[]} />);
    const chart = screen.getByRole("img", { name: /Pace/ });
    expect(chart).toHaveAccessibleDescription(/Pace ranged from 5:10 to 6:05 per km/);
  });

  it("says so instead of drawing an empty frame when a metric has no data", () => {
    const noHr = points.map((p) => ({ ...p, hr: null }));
    renderChart(
      <MetricChart metric="hr" label="Heart rate" unit="bpm" points={noHr} walking={[]} />,
    );
    expect(screen.getByText("No heart rate data recorded")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("explains the shading for run/walk activities only", () => {
    const { rerender } = renderChart(
      <MetricChart
        metric="pace"
        label="Pace"
        unit="/km"
        points={points}
        walking={[{ x1: 500, x2: 900 }]}
      />,
    );
    expect(screen.getByText("Shaded: walking")).toBeInTheDocument();
    rerender(
      <HoverProvider>
        <MetricChart metric="pace" label="Pace" unit="/km" points={points} walking={[]} />
      </HoverProvider>,
    );
    expect(screen.queryByText("Shaded: walking")).not.toBeInTheDocument();
  });

  it("does not throw when pace has a stationary gap", () => {
    expect(() =>
      renderChart(
        <MetricChart
          metric="pace"
          label="Pace"
          unit="/km"
          points={[pt(0), pt(10, { pace: null }), pt(20)]}
          walking={[]}
        />,
      ),
    ).not.toThrow();
  });
});

describe("RunCharts", () => {
  it("renders one chart per metric that has data, labelling elevation as approximate", () => {
    const noCad = points.map((p) => ({ ...p, cad: null }));
    renderChart(<RunCharts points={noCad} walking={[]} zones={null} />);
    expect(screen.getAllByRole("img").map((el) => el.getAttribute("aria-label"))).toEqual([
      "Pace chart",
      "Heart rate chart",
      "Elevation (approximate) chart",
    ]);
    expect(screen.queryByText(/No cadence/)).not.toBeInTheDocument();
  });

  it("shows a single line when nothing was recorded", () => {
    renderChart(<RunCharts points={[]} walking={[]} zones={null} />);
    expect(screen.getByText("No chart data recorded")).toBeInTheDocument();
  });
});
