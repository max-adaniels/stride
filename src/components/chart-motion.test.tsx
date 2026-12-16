import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Recharts measures itself, which jsdom cannot; stand-ins show the props each series gets.
vi.mock("recharts", () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Nothing = () => null;
  const Series = (kind: string) =>
    function Series({
      isAnimationActive,
      animationDuration,
      children,
    }: {
      isAnimationActive?: boolean;
      animationDuration?: number;
      children?: React.ReactNode;
    }) {
      return (
        <div
          data-testid={kind}
          data-animate={String(isAnimationActive)}
          data-duration={String(animationDuration)}
        >
          {children}
        </div>
      );
    };
  return {
    ResponsiveContainer: Box,
    LineChart: Box,
    BarChart: Box,
    ComposedChart: Box,
    CartesianGrid: Nothing,
    XAxis: Nothing,
    YAxis: Nothing,
    Tooltip: Nothing,
    ReferenceArea: Nothing,
    ReferenceLine: Nothing,
    Cell: Nothing,
    Line: Series("line"),
    Bar: Series("bar"),
  };
});
const reduced = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/motion", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/motion")>()),
  usePrefersReducedMotion: () => reduced.on,
}));

import { HoverProvider } from "@/app/(app)/activities/[id]/hover-context";
import { MetricChart } from "@/app/(app)/activities/[id]/metric-chart";
import { OverlayChart } from "@/app/(app)/compare/overlay-chart";
import { TrendChart } from "./trend-chart";

const points = [0, 1000, 2000].map((distM) => ({
  distM,
  t: distM / 3,
  pace: 330,
  hr: 150,
  alt: 1500,
  cad: 168,
}));

function charts() {
  return render(
    <HoverProvider>
      <MetricChart metric="pace" label="Pace" unit="/km" points={points} walking={[]} />
      <TrendChart
        title="Weekly distance"
        kind="bar"
        format="km"
        rows={[{ label: "23 Nov", km: 12 }]}
        series={[{ key: "km", label: "Distance", colour: "var(--primary)" }]}
      />
      <OverlayChart
        a={{ name: "A", splits: [{ km: 1, paceSPerKm: 330 }] }}
        b={{ name: "B", splits: [{ km: 1, paceSPerKm: 340 }] }}
      />
    </HoverProvider>,
  );
}

beforeEach(() => {
  reduced.on = false;
});

describe("chart motion", () => {
  it("draws lines and bars in over 600 ms", () => {
    charts();
    const series = [...screen.getAllByTestId("line"), ...screen.getAllByTestId("bar")];
    expect(series.length).toBeGreaterThanOrEqual(4);
    for (const s of series) {
      expect(s).toHaveAttribute("data-animate", "true");
      expect(s).toHaveAttribute("data-duration", "600");
    }
  });

  it("draws them complete at once under reduced motion", () => {
    reduced.on = true;
    charts();
    for (const s of [...screen.getAllByTestId("line"), ...screen.getAllByTestId("bar")]) {
      expect(s).toHaveAttribute("data-animate", "false");
    }
  });
});
