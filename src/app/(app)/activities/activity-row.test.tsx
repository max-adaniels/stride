import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ActivityListRow } from "@/lib/activities/list";

// Stand-in for React's ViewTransition that shows the name it was given.
vi.mock("@/components/view-transition", () => ({
  ViewTransition: (p: {
    name?: string;
    default?: string;
    share?: string;
    children: React.ReactNode;
  }) => (
    <div data-vt-name={p.name} data-vt-default={p.default} data-vt-share={p.share}>
      {p.children}
    </div>
  ),
}));

import { ActivityRow } from "./activity-row";

const base: ActivityListRow = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Morning run",
  started_at: "2026-11-07T16:35:00Z",
  utc_offset_min: 120,
  timezone: "Africa/Johannesburg",
  run_type: "easy",
  distance_m: 8430,
  moving_s: 2530,
  avg_pace_s_per_km: 342,
  avg_hr: 152,
  verdict: null,
  route_geojson: null,
  source: "fit",
  has_gps: false,
};

describe("ActivityRow", () => {
  it("shares a view-transition name with the run's page, so the card grows into its header", () => {
    render(<ActivityRow row={base} pieces={[]} />);
    const shared = document.querySelector(`[data-vt-name="activity-${base.id}"]`);
    expect(shared).not.toBeNull();
    expect(shared).toHaveTextContent("Morning run");
  });

  it("animates only as a pair with its page, not as its own enter or exit", () => {
    render(<ActivityRow row={base} pieces={[]} />);
    const shared = document.querySelector(`[data-vt-name="activity-${base.id}"]`);
    // Unpaired, the card moves with the page's themed change instead of on its own.
    expect(shared).toHaveAttribute("data-vt-default", "none");
    expect(shared).toHaveAttribute("data-vt-share", "activity-morph");
  });

  it("shows the headline numbers and links to the run", () => {
    render(<ActivityRow row={base} pieces={[]} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", `/activities/${base.id}`);
    expect(screen.getByText("8.43 km")).toBeInTheDocument();
    expect(screen.getByText("42:10")).toBeInTheDocument();
    expect(screen.getByText("5:42 /km")).toBeInTheDocument();
    expect(screen.getByText("152 bpm")).toBeInTheDocument();
    expect(screen.getByText("Sat 7 Nov 2026, 18:35")).toBeInTheDocument();
  });

  it("keeps the four stats in fixed grid columns, so values line up from row to row", () => {
    render(<ActivityRow row={{ ...base, avg_hr: null }} pieces={[]} />);
    const stats = screen.getByText("8.43 km").closest("dl")!;
    expect(stats).toHaveClass("grid", "grid-cols-2", "sm:grid-cols-4");
    // A missing value still holds its column.
    expect(stats.querySelectorAll("dd")).toHaveLength(4);
  });

  it("hides the verdict badge when there is no verdict, and labels it in text when there is", () => {
    const { rerender } = render(<ActivityRow row={base} pieces={[]} />);
    expect(screen.queryByText("Solid run")).not.toBeInTheDocument();
    rerender(<ActivityRow row={{ ...base, verdict: "solid" }} pieces={[]} />);
    expect(screen.getByText("Solid run")).toBeInTheDocument();
  });

  it("tags manual runs", () => {
    render(<ActivityRow row={{ ...base, source: "manual" }} pieces={[]} />);
    expect(screen.getByText("manual")).toBeInTheDocument();
  });

  it("draws a thumbnail only when a route exists", () => {
    const { container, rerender } = render(<ActivityRow row={base} pieces={[]} />);
    expect(container.querySelector("polyline")).toBeNull();
    rerender(
      <ActivityRow
        row={{ ...base, has_gps: true }}
        pieces={[
          [
            [28, -26],
            [28.01, -26.01],
          ],
        ]}
      />,
    );
    expect(container.querySelector("polyline")).not.toBeNull();
  });

  it("draws one line per visible piece of the route", () => {
    const { container } = render(
      <ActivityRow
        row={{ ...base, has_gps: true }}
        pieces={[
          [
            [28, -26],
            [28.01, -26],
          ],
          [
            [28.03, -26],
            [28.04, -26.01],
          ],
        ]}
      />,
    );
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });
});
