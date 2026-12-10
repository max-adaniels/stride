import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import type { History } from "@/lib/comparison/load";
import { makeRun } from "@/lib/comparison/test-helpers";
import type { RunSummary } from "@/lib/comparison/types";
import { buildComparisonView } from "@/lib/comparison/view";
import { ComparisonPanel } from "./comparison-panel";

const SELF_ID = "11111111-1111-4111-8111-111111111111";
const self = makeRun({ id: SELF_ID, startedAt: "2026-12-01T07:00:00Z", movingS: 1750 });
const earlier = (i: number, over: Partial<RunSummary> = {}) =>
  makeRun({ id: `e${i}`, name: `Run ${i}`, startedAt: `2026-11-${10 + i}T07:00:00Z`, ...over });
const view = (over: Partial<History> = {}, own = {}, me: RunSummary = self) =>
  buildComparisonView(me, { similar: [], earlierBests: {}, hasEarlierRun: true, ...over }, own);

describe("ComparisonPanel", () => {
  it("compares with the most recent, best and last-five runs", () => {
    render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view({ similar: [earlier(3), earlier(2), earlier(1, { movingS: 1700 })] })}
      />,
    );
    expect(screen.getByRole("heading", { name: "Compared with earlier runs" })).toBeInTheDocument();
    const recent = screen.getByRole("region", { name: "vs most recent similar run" });
    expect(within(recent).getByText(/6:00 → 5:50 \/km · 2\.8% faster/)).toBeInTheDocument();
    expect(within(recent).getByText("Heart rate")).toBeInTheDocument();
    expect(within(recent).getByText("Efficiency")).toBeInTheDocument();
    expect(within(recent).getByText("Cadence")).toBeInTheDocument();
    expect(within(recent).getByText("Time")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "vs best similar run" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "vs last 3 average" })).toBeInTheDocument();
  });

  it("links each single-run comparison to the compare page", () => {
    render(
      <ComparisonPanel activityId={SELF_ID} view={view({ similar: [earlier(2), earlier(1)] })} />,
    );
    const links = screen.getAllByRole("link", { name: /^Compare with Run/ });
    expect(links[0]).toHaveAttribute("href", `/compare?a=${SELF_ID}&b=e2`);
    const last = screen.getByRole("region", { name: "vs last 2 average" });
    expect(within(last).queryByRole("link")).not.toBeInTheDocument();
  });

  it("adds running numbers on a run/walk run", () => {
    const running = { paceSPerKm: 330, sharePercent: 50, avgHr: 170 };
    const rw = { isRunWalk: true, running };
    render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view({ similar: [earlier(1, rw)] }, {}, { ...self, ...rw })}
      />,
    );
    const recent = screen.getByRole("region", { name: "vs most recent similar run" });
    for (const label of ["Running pace", "Running share", "Running heart rate"]) {
      expect(within(recent).getByText(label)).toBeInTheDocument();
    }
  });

  it("explains when there are no similar earlier runs", () => {
    render(<ComparisonPanel activityId={SELF_ID} view={view()} />);
    expect(
      screen.getByText(
        "No similar earlier runs yet. Comparisons start after your next run of about this distance.",
      ),
    ).toBeInTheDocument();
  });

  it("explains when one more run is needed for the average", () => {
    render(<ComparisonPanel activityId={SELF_ID} view={view({ similar: [earlier(1)] })} />);
    expect(
      screen.getByText("1 similar earlier run. One more is needed for the 5-run average."),
    ).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "vs most recent similar run" })).toBeInTheDocument();
  });

  it("shows same-route times, even with one earlier run", () => {
    render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view({ similar: [earlier(2, { movingS: 2020 }), earlier(1, { movingS: 1985 })] })}
      />,
    );
    expect(
      screen.getByText(
        "Same route: 2 earlier runs. Your time 29:10, fastest before 33:05, last time 33:40.",
      ),
    ).toBeInTheDocument();
  });

  it("says one earlier run in the singular", () => {
    render(<ComparisonPanel activityId={SELF_ID} view={view({ similar: [earlier(1)] })} />);
    expect(screen.getByText(/^Same route: 1 earlier run\./)).toBeInTheDocument();
  });

  it("lists personal bests", () => {
    render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view({ earlierBests: { "5km": 1900 } }, { "5km": 1850, "1km": 330 })}
      />,
    );
    expect(screen.getByText("New personal best: 1 km 5:30")).toBeInTheDocument();
    expect(screen.getByText("New personal best: 5 km 30:50 (was 31:40)")).toBeInTheDocument();
  });

  it("says not recorded instead of NaN for a run without heart rate", () => {
    render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view({ similar: [earlier(1, { avgHr: null })] })}
      />,
    );
    expect(screen.getAllByText(/not recorded/).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/NaN/);
  });

  it("renders nothing without a view", () => {
    const { container } = render(<ComparisonPanel activityId={SELF_ID} view={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("has no accessibility violations with data and when empty", async () => {
    const full = render(
      <ComparisonPanel
        activityId={SELF_ID}
        view={view(
          { similar: [earlier(2), earlier(1)], earlierBests: { "5km": 1900 } },
          { "5km": 1850 },
        )}
      />,
    );
    expect(await axe(full.container)).toHaveNoViolations();
    full.unmount();
    const empty = render(<ComparisonPanel activityId={SELF_ID} view={view()} />);
    expect(await axe(empty.container)).toHaveNoViolations();
  });
});
