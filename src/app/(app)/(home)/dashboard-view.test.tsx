import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { buildDashboard } from "@/lib/trends/dashboard";
import type { CurrentBest, LastRun } from "@/lib/trends/load";
import { runOn } from "@/lib/trends/test-helpers";
import { DashboardView } from "./dashboard-view";

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02";

const lastRun: LastRun = {
  id: "a9",
  name: "Evening run",
  startedAt: "2026-12-02T16:00:00Z",
  distanceM: 5200,
  movingS: 2000,
  paceSPerKm: 384.6,
  verdict: "needs_attention",
  route: null,
  topFinding: { kind: "problem", title: "Faded in the second half" },
};
const bests: CurrentBest[] = [
  { label: "5km", value: 1700, activityId: "a2", achievedAt: "2026-11-09T05:00:00Z" },
  { label: "longest", value: 8200, activityId: "a3", achievedAt: "2026-11-20T05:00:00Z" },
];
const numbers = buildDashboard(
  [
    runOn("2026-11-24", { distanceM: 4000, movingS: 1500 }),
    runOn("2026-12-01", { distanceM: 4800, movingS: 1700 }),
    runOn("2026-12-02", { distanceM: 5200, movingS: 2000 }),
  ],
  { today: TODAY, timeZone: TZ },
);

const data = { timeZone: TZ, numbers, lastRun, lastRunPieces: [], bests };

describe("DashboardView", () => {
  it("shows this week against last week", () => {
    render(<DashboardView data={data} />);
    const week = screen.getByRole("region", { name: "This week" });
    // The chart's hidden table repeats the number, so look only at the stat.
    expect(within(week).getByText("10.0 km", { selector: "dd > .count-up" })).toBeInTheDocument();
    // "Last week" and its value are one line of text; the value is kept from breaking inside.
    const lastWeek = (text: string) =>
      within(week).getByText((_, el) => el?.tagName === "DD" && el.textContent === text);
    expect(lastWeek("Last week 4.0 km")).toBeInTheDocument();
    expect(within(week).getByText("1:01:40")).toBeInTheDocument();
    expect(lastWeek("Last week 25:00")).toBeInTheDocument();
    expect(within(week).getByText("2")).toBeInTheDocument();
    expect(lastWeek("Last week 1")).toBeInTheDocument();
    expect(within(week).getByRole("link", { name: "See all trends" })).toHaveAttribute(
      "href",
      "/trends",
    );
  });

  it("shows the last run with its verdict and top finding", () => {
    render(<DashboardView data={data} />);
    const card = screen.getByRole("region", { name: "Last run" });
    expect(within(card).getByRole("link", { name: "Evening run" })).toHaveAttribute(
      "href",
      "/activities/a9",
    );
    expect(within(card).getByText("Wed 2 Dec")).toBeInTheDocument();
    expect(within(card).getByText("5.20 km")).toBeInTheDocument();
    expect(within(card).getByText("6:25 /km")).toBeInTheDocument();
    expect(within(card).getByText("Needs attention")).toBeInTheDocument();
    expect(within(card).getByText("Faded in the second half")).toBeInTheDocument();
    // The finding's kind is in words, not only colour.
    expect(within(card).getByText("Problem:")).toBeInTheDocument();
  });

  it("shows the streak and rest", () => {
    render(<DashboardView data={data} />);
    const r = screen.getByRole("region", { name: "Streak and rest" });
    // Runs on 24 Nov, 1 Dec and today: 2 weeks, 2 runs this week.
    expect(within(r).getByText("2 weeks in a row")).toBeInTheDocument();
    expect(within(r).getByText("2 runs this week")).toBeInTheDocument();
    expect(within(r).getByText("You ran today")).toBeInTheDocument();
    const flame = r.querySelector("[data-size]");
    expect(flame).toHaveAttribute("data-size", "medium");
    expect(flame).toHaveAttribute("aria-hidden", "true");
  });

  it("shows a large flame from 3 runs this week and the singular week", () => {
    const three = buildDashboard([], {
      today: TODAY,
      timeZone: TZ,
      runDates: ["2026-11-30", "2026-12-01", "2026-12-02"],
    });
    render(<DashboardView data={{ ...data, numbers: three }} />);
    const r = screen.getByRole("region", { name: "Streak and rest" });
    expect(within(r).getByText("1 week in a row")).toBeInTheDocument();
    expect(within(r).getByText("3 runs this week")).toBeInTheDocument();
    expect(r.querySelector("[data-size]")).toHaveAttribute("data-size", "large");
  });

  it("says how long since the last run", () => {
    const old = buildDashboard([runOn("2026-11-28")], { today: TODAY, timeZone: TZ });
    render(<DashboardView data={{ ...data, numbers: old }} />);
    const r = screen.getByRole("region", { name: "Streak and rest" });
    // 28 Nov is last week, so the streak is still alive at 1 week.
    expect(within(r).getByText("1 week in a row")).toBeInTheDocument();
    expect(within(r).getByText("No runs yet this week")).toBeInTheDocument();
    expect(r.querySelector("[data-size]")).toBeNull();
    expect(within(r).getByText("4 days since your last run")).toBeInTheDocument();
  });

  it("says when there is no current streak", () => {
    const old = buildDashboard([runOn("2026-11-18")], { today: TODAY, timeZone: TZ });
    render(<DashboardView data={{ ...data, numbers: old }} />);
    const r = screen.getByRole("region", { name: "Streak and rest" });
    expect(within(r).getByText("No current streak")).toBeInTheDocument();
  });

  it("lists personal bests with links to their runs", () => {
    render(<DashboardView data={data} />);
    const list = screen.getByRole("region", { name: "Personal bests" });
    expect(within(list).getByRole("link", { name: /5 km/ })).toHaveAttribute(
      "href",
      "/activities/a2",
    );
    expect(within(list).getByText("28:20")).toBeInTheDocument();
    expect(within(list).getByText("8.20 km")).toBeInTheDocument();
  });

  it("leads a new user to Import", () => {
    render(<DashboardView data={{ ...data, lastRun: null, bests: [] }} />);
    expect(screen.getByRole("heading", { name: "Welcome to Stride" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Import runs" })).toHaveAttribute("href", "/import");
    expect(screen.queryByRole("region", { name: "This week" })).toBeNull();
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<DashboardView data={data} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("draws the last run thumbnail from the clipped pieces", () => {
    const { container } = render(
      <DashboardView
        data={{
          ...data,
          lastRunPieces: [
            [
              [28, -26],
              [28.01, -26],
            ],
            [
              [28.03, -26],
              [28.04, -26.01],
            ],
          ],
        }}
      />,
    );
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });
});
