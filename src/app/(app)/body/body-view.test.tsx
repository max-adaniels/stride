import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import { describe, expect, it, vi } from "vitest";
import type { BodyEntry } from "@/lib/body/types";
import { parseRange } from "@/lib/trends/range";
import { acceptRestingHr } from "./actions";
import { BodyView, type BodyViewData } from "./body-view";

vi.mock("./actions", () => ({
  saveMeasurement: vi.fn(),
  saveBodyDetails: vi.fn(),
  deleteMeasurement: vi.fn(),
  acceptRestingHr: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../settings/recheck-runs", () => ({
  RecheckRuns: ({ totalRuns }: { totalRuns: number }) => <p>Re-checking {totalRuns} runs</p>,
}));

const TODAY = "2026-12-09";
const e = (measuredOn: string, weightKg: number): BodyEntry => ({
  id: measuredOn,
  measuredOn,
  weightKg,
  bodyFatPct: null,
  restingHr: null,
  note: null,
});

const data = (over: Partial<BodyViewData> = {}): BodyViewData => ({
  timeZone: "Africa/Johannesburg",
  today: TODAY,
  userId: "u1",
  range: parseRange("12w", TODAY),
  details: { heightCm: 178, sex: null, restingHr: 55 },
  entries: [e("2026-12-08", 74), e("2026-11-10", 72)],
  suggestion: null,
  ...over,
});

describe("BodyView", () => {
  it("empty: one sentence, the Add measurement form and no chart", () => {
    render(<BodyView data={data({ entries: [] })} />);
    expect(screen.getByRole("heading", { level: 1, name: "Body" })).toBeInTheDocument();
    expect(
      screen.getByText("Log your weight to see how it changes over time."),
    ).toBeInTheDocument();
    expect(screen.getByRole("form", { name: "Add measurement" })).toBeInTheDocument();
    expect(screen.queryByRole("figure")).toBeNull();
    expect(screen.queryByRole("table", { name: "Entries" })).toBeNull();
  });

  it("with entries: ranges, latest, change, chart and table", () => {
    render(<BodyView data={data()} />);
    const nav = screen.getByRole("navigation", { name: "Range" });
    expect(within(nav).getByRole("link", { name: "12 weeks" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "1 year" })).toHaveAttribute(
      "href",
      "/body?range=1y",
    );
    const weight = screen.getByRole("region", { name: "Weight" });
    expect(within(weight).getByText("74.0 kg", { selector: "dd" })).toBeInTheDocument();
    expect(within(weight).getByText("+2.0 kg over 12 weeks")).toBeInTheDocument();
    expect(within(weight).getByRole("heading", { name: "Weight over time" })).toBeInTheDocument();
    expect(within(weight).getByRole("list", { name: "Key" })).toHaveTextContent("7-day average");
    const table = screen.getByRole("table", { name: "Entries" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
  });

  it("shows a fall with a real minus sign and no change with one entry", () => {
    const { unmount } = render(
      <BodyView data={data({ entries: [e("2026-12-08", 70.5), e("2026-11-10", 72)] })} />,
    );
    expect(screen.getByText("−1.5 kg over 12 weeks")).toBeInTheDocument();
    unmount();
    render(<BodyView data={data({ entries: [e("2026-12-08", 70.5)] })} />);
    expect(screen.queryByText(/over 12 weeks/)).toBeNull();
  });

  it("shows the resting heart rate suggestion", () => {
    render(<BodyView data={data({ suggestion: { entryId: "2026-12-08", value: 52 } })} />);
    expect(screen.getByText("Use 52 bpm as your resting heart rate?")).toBeInTheDocument();
  });

  it("links back to Settings", () => {
    render(<BodyView data={data()} />);
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("never mentions targets, goals, BMI, calories or diets", () => {
    const { container } = render(
      <BodyView data={data({ suggestion: { entryId: "2026-12-08", value: 52 } })} />,
    );
    expect(container.textContent).not.toMatch(/target|goal|BMI|calorie|diet/i);
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<BodyView data={data()} />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it("keeps the re-check showing after accepting, when the refreshed page has no suggestion", async () => {
    vi.mocked(acceptRestingHr).mockResolvedValue({ ok: true, totalRuns: 37 });
    const { rerender } = render(
      <BodyView data={data({ suggestion: { entryId: "2026-12-08", value: 52 } })} />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Use 52 bpm" }));
    });
    // The server action refreshes /body: Settings now holds 52, so there is no suggestion.
    rerender(
      <BodyView
        data={data({ suggestion: null, details: { heightCm: 178, sex: null, restingHr: 52 } })}
      />,
    );
    expect(screen.getByText("Resting heart rate set to 52 bpm.")).toBeInTheDocument();
    expect(screen.getByText("Re-checking 37 runs")).toBeInTheDocument();
  });

  it("labels chart dates with the year when entries span years, so no two match", () => {
    render(
      <BodyView
        data={data({
          range: parseRange("all", TODAY),
          entries: [e("2026-12-08", 74), e("2025-12-08", 72)],
        })}
      />,
    );
    const table = screen.getByRole("table", { name: "Weight over time" });
    expect(within(table).getByRole("rowheader", { name: "8 Dec 2025" })).toBeInTheDocument();
    expect(within(table).getByRole("rowheader", { name: "8 Dec 2026" })).toBeInTheDocument();
  });
});
