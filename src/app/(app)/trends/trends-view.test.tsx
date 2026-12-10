import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { buildTrends, parseRange } from "@/lib/trends/range";
import { runOn } from "@/lib/trends/test-helpers";
import { addDays } from "@/lib/trends/weeks";
import { TrendsView } from "./trends-view";

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02";

/** Mon, Wed, Fri runs for `weeks` weeks ending last week. */
function training(weeks: number) {
  const first = addDays("2026-11-30", -weeks * 7);
  const runs = [];
  for (let w = 0; w < weeks; w++) {
    for (const d of [0, 2, 4]) runs.push(runOn(addDays(first, w * 7 + d)));
  }
  return runs;
}

const view = (runs: ReturnType<typeof training>, range = "12w") =>
  buildTrends(runs, parseRange(range, TODAY), { today: TODAY, timeZone: TZ });

describe("TrendsView", () => {
  it("links every range and marks the current one", () => {
    render(<TrendsView trends={view(training(6), "4w")} />);
    const nav = screen.getByRole("navigation", { name: "Range" });
    expect(within(nav).getByRole("link", { name: "4 weeks" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "1 year" })).toHaveAttribute(
      "href",
      "/trends?range=1y",
    );
    expect(within(nav).getByRole("link", { name: "12 weeks" })).not.toHaveAttribute("aria-current");
  });

  it("shows every chart", () => {
    render(<TrendsView trends={view(training(6))} />);
    for (const name of [
      "Weekly distance",
      "Runs per week",
      "Average pace",
      "Average heart rate",
      "Time in zones",
      "Efficiency",
    ]) {
      expect(screen.getByRole("heading", { name })).toBeInTheDocument();
    }
  });

  it("says when period coaching needs more weeks", () => {
    render(<TrendsView trends={view(training(2))} />);
    expect(
      screen.getByText(
        "Period coaching needs 4 complete weeks of runs. You have 2, so 2 more to go.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "What's working" })).toBeNull();
  });

  it("lists what to change and what is working, with evidence", () => {
    render(<TrendsView trends={view(training(6))} />);
    const working = screen.getByRole("region", { name: "What's working" });
    expect(within(working).getByText("Consistent training")).toBeInTheDocument();
    expect(within(working).getByText("Runs per week")).toBeInTheDocument();
    expect(within(working).getByText("3")).toBeInTheDocument();
    // Default zones are 1200 of 1800 s easy (67%): a Problem.
    const change = screen.getByRole("region", { name: "What to change" });
    expect(within(change).getByText("Too much of your running is hard")).toBeInTheDocument();
    expect(within(change).getByText(/Make easy days easier/)).toBeInTheDocument();
  });

  it("says what was not assessed", () => {
    render(<TrendsView trends={view(training(6))} />);
    expect(screen.getByText(/Efficiency: needs 8 complete weeks, has 6/)).toBeInTheDocument();
  });

  it("leads to Import with no runs", () => {
    render(<TrendsView trends={view([], "12w")} />);
    expect(screen.getByRole("link", { name: "Import runs" })).toHaveAttribute("href", "/import");
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<TrendsView trends={view(training(6))} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  describe("weight overlay", () => {
    it("has no weight link without body entries", () => {
      render(<TrendsView trends={view(training(6))} />);
      expect(screen.queryByRole("link", { name: "Show weight" })).toBeNull();
    });

    it("offers 'Show weight' when entries exist", () => {
      render(
        <TrendsView
          trends={view(training(6))}
          weight={{ show: false, available: true, values: [] }}
        />,
      );
      expect(screen.getByRole("link", { name: "Show weight" })).toHaveAttribute(
        "href",
        "/trends?range=12w&weight=1",
      );
    });

    it("shown: 'Hide weight', a Body link, ranges keep it, and the distance chart has it", () => {
      const trends = view(training(6));
      const values = trends.buckets.map((_, i) => (i === trends.buckets.length - 1 ? 72.5 : null));
      render(<TrendsView trends={trends} weight={{ show: true, available: true, values }} />);
      expect(screen.getByRole("link", { name: "Hide weight" })).toHaveAttribute(
        "href",
        "/trends?range=12w",
      );
      expect(screen.getByRole("link", { name: "Body" })).toHaveAttribute("href", "/body");
      const nav = screen.getByRole("navigation", { name: "Range" });
      expect(within(nav).getByRole("link", { name: "1 year" })).toHaveAttribute(
        "href",
        "/trends?range=1y&weight=1",
      );
      const distance = screen.getByRole("table", { name: "Weekly distance" });
      expect(within(distance).getByRole("columnheader", { name: "Weight" })).toBeInTheDocument();
      expect(distance).toHaveTextContent("72.5 kg");
      const runs = screen.getByRole("table", { name: "Runs per week" });
      expect(within(runs).queryByRole("columnheader", { name: "Weight" })).toBeNull();
    });

    it("monthly buckets: no overlay, and says why", () => {
      const runs = [runOn("2024-06-03"), runOn("2026-11-30")];
      const trends = buildTrends(runs, parseRange("all", TODAY), { today: TODAY, timeZone: TZ });
      expect(trends.unit).toBe("month");
      render(<TrendsView trends={trends} weight={{ show: true, available: true, values: [] }} />);
      expect(screen.getByText("Weight is shown on weekly ranges")).toBeInTheDocument();
      const distance = screen.getByRole("table", { name: "Monthly distance" });
      expect(within(distance).queryByRole("columnheader", { name: "Weight" })).toBeNull();
    });
  });
});
