import { render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it } from "vitest";
import { compareTo } from "@/lib/comparison/compare";
import type { ComparePageData } from "@/lib/comparison/compare-page";
import { makeRun } from "@/lib/comparison/test-helpers";
import { CompareView } from "./compare-view";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const runA = makeRun({ id: A, name: "Run one", startedAt: "2026-12-01T07:00:00Z", movingS: 1750 });
const runB = makeRun({ id: B, name: "Run two" });

function page(over: Partial<ComparePageData> = {}): ComparePageData {
  return {
    state: "none",
    a: null,
    b: null,
    splitsA: [],
    splitsB: [],
    suggestions: [],
    recent: [runA, runB],
    differentSport: false,
    rows: [],
    summary: "",
    error: null,
    ...over,
  };
}

const both = (over: Partial<ComparePageData> = {}) =>
  page({
    state: "both",
    a: runA,
    b: runB,
    splitsA: [{ km: 1, paceSPerKm: 350 }],
    splitsB: [{ km: 1, paceSPerKm: 360 }],
    suggestions: [runB],
    rows: compareTo(runA, runB),
    summary: "Run A was 2.8% faster than run B.",
    ...over,
  });

describe("CompareView", () => {
  it("with nothing picked, explains what to do and lists recent runs to pick from", () => {
    render(<CompareView data={page()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Compare runs" })).toBeInTheDocument();
    expect(screen.getByText("Pick two runs to compare.")).toBeInTheDocument();
    const pickA = screen.getByRole("combobox", { name: "Run A" });
    expect(within(pickA).getByRole("option", { name: /Run one/ })).toHaveValue(A);
    expect(within(pickA).getByRole("option", { name: /Run two/ })).toHaveValue(B);
    expect(screen.getByRole("button", { name: "Compare" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Run A" }).closest("form")).toHaveAttribute(
      "action",
      "/compare",
    );
  });

  it("with one run picked, offers its similar runs first", () => {
    render(<CompareView data={page({ state: "one", a: runA, suggestions: [runB] })} />);
    expect(screen.getByRole("combobox", { name: "Run A" })).toHaveValue(A);
    const pickB = screen.getByRole("combobox", { name: "Run B" });
    const similar = within(pickB).getByRole("group", { name: "Similar runs" });
    expect(within(similar).getByRole("option", { name: /Run two/ })).toHaveValue(B);
  });

  it("says when there are no similar runs to suggest", () => {
    render(<CompareView data={page({ state: "one", a: runA })} />);
    expect(
      screen.getByText("No similar earlier runs to suggest. Pick any run below."),
    ).toBeInTheDocument();
  });

  it("with both picked, shows the summary, the delta table and links to both runs", () => {
    render(<CompareView data={both()} />);
    expect(screen.getByText("Run A was 2.8% faster than run B.")).toBeInTheDocument();
    const table = screen.getByRole("table", { name: "Run A against run B" });
    const pace = within(table).getByRole("row", { name: /^Pace/ });
    expect(pace).toHaveTextContent("5:50 /km");
    expect(pace).toHaveTextContent("6:00 /km");
    expect(pace).toHaveTextContent("2.8% faster");
    for (const label of ["Time", "Heart rate", "Efficiency", "Cadence"]) {
      expect(within(table).getByRole("row", { name: new RegExp(`^${label}`) })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Run one" })).toHaveAttribute(
      "href",
      `/activities/${A}`,
    );
    expect(screen.getByRole("link", { name: "Run two" })).toHaveAttribute(
      "href",
      `/activities/${B}`,
    );
  });

  it("warns when the sports differ", () => {
    render(<CompareView data={both({ differentSport: true })} />);
    expect(
      screen.getByText("These are different sports, so the comparison is rough."),
    ).toBeInTheDocument();
  });

  it("says not recorded for a missing value instead of NaN", () => {
    const noHr = { ...runB, avgHr: null };
    render(<CompareView data={both({ b: noHr, rows: compareTo(runA, noHr) })} />);
    const table = screen.getByRole("table", { name: "Run A against run B" });
    expect(within(table).getByRole("row", { name: /^Heart rate/ })).toHaveTextContent(
      "not recorded",
    );
    expect(document.body.textContent).not.toMatch(/NaN/);
  });

  it("reports a run that could not be found and keeps the pickers", () => {
    render(<CompareView data={page({ state: "one", a: runA, error: "not_found" })} />);
    expect(screen.getByText("That run could not be found.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Run B" })).toBeInTheDocument();
  });

  it("asks for two different runs", () => {
    render(<CompareView data={page({ state: "one", a: runA, error: "same_run" })} />);
    expect(screen.getByText("Pick two different runs.")).toBeInTheDocument();
  });

  it("has no accessibility violations in each state", async () => {
    for (const data of [page(), page({ state: "one", a: runA, suggestions: [runB] }), both()]) {
      const view = render(<CompareView data={data} />);
      expect(await axe(view.container)).toHaveNoViolations();
      view.unmount();
    }
  });
});
