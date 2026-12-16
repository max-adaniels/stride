import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { CoachingPanel, formatEvidenceValue, type PanelFinding } from "./coaching-panel";

const ID = "11111111-1111-4111-8111-111111111111";

const finding = (over: Partial<PanelFinding> = {}): PanelFinding => ({
  rule_code: "H2",
  kind: "problem",
  title: "Running stretches were intense",
  explanation: "Your heart rate was high.",
  evidence: {},
  suggestion: null,
  priority: 10,
  ...over,
});

type Props = Partial<React.ComponentProps<typeof CoachingPanel>>;
const renderPanel = (props: Props = {}) =>
  render(
    <CoachingPanel
      activityId={ID}
      verdict="needs_attention"
      findings={[]}
      notAssessed={[]}
      analysed
      stale={false}
      {...props}
    />,
  );

describe("CoachingPanel groups", () => {
  it("puts problem and watch under What to improve, problem first", () => {
    renderPanel({
      findings: [
        finding({ rule_code: "P2", kind: "watch", title: "Watch one", priority: 20 }),
        finding({ rule_code: "H2", kind: "problem", title: "Problem one", priority: 10 }),
      ],
    });
    const group = screen.getByRole("region", { name: "What to improve" });
    const titles = within(group)
      .getAllByRole("heading", { level: 4 })
      .map((h) => h.textContent);
    expect(titles).toEqual(["Problem one", "Watch one"]);
  });

  it("orders by priority then rule code within a group", () => {
    renderPanel({
      findings: [
        finding({ rule_code: "B", kind: "problem", title: "B", priority: 5 }),
        finding({ rule_code: "A", kind: "problem", title: "A", priority: 5 }),
        finding({ rule_code: "Z", kind: "problem", title: "Z", priority: 1 }),
      ],
    });
    const titles = screen.getAllByRole("heading", { level: 4 }).map((h) => h.textContent);
    expect(titles).toEqual(["Z", "A", "B"]);
  });

  it("puts strength under What went well and ok and info under Worth knowing", () => {
    renderPanel({
      verdict: "strong",
      findings: [
        finding({ rule_code: "C1", kind: "strength", title: "Good cadence" }),
        finding({ rule_code: "D1", kind: "info", title: "Doubtful HR", priority: 30 }),
        finding({ rule_code: "R1", kind: "ok", title: "Steady pace", priority: 20 }),
      ],
    });
    expect(
      within(screen.getByRole("region", { name: "What went well" })).getByText("Good cadence"),
    ).toBeInTheDocument();
    const worth = within(screen.getByRole("region", { name: "Worth knowing" }));
    expect(worth.getByText("Steady pace")).toBeInTheDocument();
    expect(worth.getByText("Doubtful HR")).toBeInTheDocument();
  });

  it("does not render empty groups", () => {
    renderPanel({ findings: [finding({ kind: "strength", title: "Nice" })] });
    expect(screen.queryByRole("region", { name: "What to improve" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Worth knowing" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "What went well" })).toBeInTheDocument();
  });

  it("shows the verdict at the top, also for not enough data with findings", () => {
    renderPanel({
      verdict: "not_enough_data",
      findings: [finding({ kind: "info", title: "Short run" })],
    });
    expect(screen.getByText("Not enough data")).toBeInTheDocument();
    expect(screen.getByText("Short run")).toBeInTheDocument();
  });
});

describe("CoachingPanel finding content", () => {
  it("shows title, explanation, formatted evidence, suggestion and the kind as text", () => {
    renderPanel({
      findings: [
        finding({
          kind: "problem",
          explanation: "Your heart rate rose.",
          suggestion: "Try a slower pace.",
          evidence: { runningHr: 178, firstHalfPace: 330, driftPercent: 6.5, cadenceSpm: 177 },
        }),
      ],
    });
    expect(screen.getByText("Running stretches were intense")).toBeInTheDocument();
    expect(screen.getByText("Your heart rate rose.")).toBeInTheDocument();
    expect(screen.getByText("Try a slower pace.")).toBeInTheDocument();
    expect(screen.getByText("178 bpm")).toBeInTheDocument();
    expect(screen.getByText("5:30 /km")).toBeInTheDocument();
    expect(screen.getByText("6.5%")).toBeInTheDocument();
    expect(screen.getByText("177 spm")).toBeInTheDocument();
    expect(screen.getByText("Problem")).toBeInTheDocument();
  });

  it("gives every kind a text label", () => {
    renderPanel({
      findings: [
        finding({ rule_code: "1", kind: "problem", title: "a" }),
        finding({ rule_code: "2", kind: "watch", title: "b" }),
        finding({ rule_code: "3", kind: "strength", title: "c" }),
        finding({ rule_code: "4", kind: "ok", title: "d" }),
        finding({ rule_code: "5", kind: "info", title: "e" }),
      ],
    });
    for (const label of ["Problem", "Watch", "Strength", "OK", "Info"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("omits the suggestion and evidence when there are none", () => {
    renderPanel({ findings: [finding({ suggestion: null, evidence: {} })] });
    expect(screen.queryByRole("definition")).not.toBeInTheDocument();
  });
});

describe("formatEvidenceValue", () => {
  it("formats by key name", () => {
    expect(formatEvidenceValue("openingPace", 300)).toBe("5:00 /km");
    expect(formatEvidenceValue("paceSPerKm", 359.6)).toBe("6:00 /km");
    expect(formatEvidenceValue("maxHr", 190.2)).toBe("190 bpm");
    expect(formatEvidenceValue("gapPercent", 12.3)).toBe("12.3%");
    expect(formatEvidenceValue("percentOfMax", 86)).toBe("86%");
    expect(formatEvidenceValue("finalSpm", 170)).toBe("170 spm");
    expect(formatEvidenceValue("lockSeconds", 125)).toBe("2:05");
    expect(formatEvidenceValue("runSegments", 10)).toBe("10");
    expect(formatEvidenceValue("runType", "easy")).toBe("easy");
  });

  it("formats comparison evidence", () => {
    expect(formatEvidenceValue("best5kmSeconds", 1850)).toBe("30:50");
    expect(formatEvidenceValue("bestLongestM", 8000)).toBe("8.00 km");
    expect(formatEvidenceValue("changePoints", 6)).toBe("6 points");
    expect(formatEvidenceValue("usualPace", 360)).toBe("6:00 /km");
  });
});

describe("evidence labels", () => {
  it("spaces distances and drops unit suffixes", () => {
    renderPanel({
      findings: [
        finding({ evidence: { best5kmSeconds: 1850, bestLongestM: 8000, changePoints: 6 } }),
      ],
    });
    expect(screen.getByText("Best 5 km")).toBeInTheDocument();
    expect(screen.getByText("Best longest")).toBeInTheDocument();
    expect(screen.getByText("Change")).toBeInTheDocument();
  });
});

describe("CoachingPanel not assessed", () => {
  it("links to Edit when effort was not assessed", () => {
    renderPanel({ notAssessed: [{ area: "effort", reason: "no run type set" }] });
    expect(screen.getByText(/Not assessed: effort \(no run type set\)/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      `/activities/${ID}/edit`,
    );
  });

  it("joins several areas with commas", () => {
    renderPanel({
      notAssessed: [
        { area: "cadence", reason: "not recorded" },
        { area: "effort", reason: "no run type set" },
      ],
    });
    expect(
      screen.getByText(/Not assessed: cadence \(not recorded\), effort \(no run type set\)/),
    ).toBeInTheDocument();
  });

  it("has no Edit link when effort is not among them", () => {
    renderPanel({ notAssessed: [{ area: "cadence", reason: "not recorded" }] });
    expect(screen.getByText(/Not assessed: cadence \(not recorded\)/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Edit" })).not.toBeInTheDocument();
  });

  it("is absent when everything was assessed", () => {
    renderPanel();
    expect(screen.queryByText(/Not assessed/)).not.toBeInTheDocument();
  });
});

describe("CoachingPanel check states", () => {
  beforeEach(() => vi.unstubAllGlobals());

  it("says Not checked yet with a Check this run button when never analysed", () => {
    renderPanel({ analysed: false, verdict: null });
    expect(screen.getByText("Not checked yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check this run" })).toBeInTheDocument();
    expect(screen.queryByText("Not assessed", { exact: false })).not.toBeInTheDocument();
  });

  it("offers Check again when the result is stale, and still shows the findings", () => {
    renderPanel({ stale: true, findings: [finding({ title: "Old finding" })] });
    expect(screen.getByText("Old finding")).toBeInTheDocument();
    expect(
      screen.getByText("Stride's checks have changed since this run was checked."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
  });

  it("offers no button when the result is current", () => {
    renderPanel();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("CoachingPanel reveal", () => {
  it("reveals each finding in turn, behind a bar in its kind's colour", () => {
    renderPanel({
      findings: [
        finding({ rule_code: "H2", kind: "problem", title: "One", priority: 10 }),
        finding({ rule_code: "P2", kind: "watch", title: "Two", priority: 20 }),
        finding({ rule_code: "S1", kind: "strength", title: "Three", priority: 5 }),
      ],
    });
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    items.forEach((li, i) => {
      expect(li).toHaveClass("reveal");
      expect(li.style.getPropertyValue("--i")).toBe(String(i));
    });
    const bar = items[0].querySelector("[data-finding-bar]");
    expect(bar).toHaveAttribute("aria-hidden", "true");
    expect(bar).toHaveClass("text-problem");
  });
});
