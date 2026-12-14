import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const acceptRestingHr = vi.fn();
vi.mock("./actions", () => ({ acceptRestingHr: (...a: unknown[]) => acceptRestingHr(...a) }));
vi.mock("../settings/recheck-runs", () => ({
  RecheckRuns: ({ totalRuns, autoStart }: { totalRuns: number; autoStart?: boolean }) => (
    <p>
      recheck {totalRuns} {autoStart ? "auto" : "manual"}
    </p>
  ),
}));

import { RhrSuggestion } from "./rhr-suggestion";

const KEY = "stride:rhr-dismissed:u1";

beforeEach(() => {
  localStorage.clear();
  acceptRestingHr.mockReset();
});

describe("RhrSuggestion", () => {
  it("asks to use the reading", () => {
    render(<RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />);
    expect(screen.getByText("Use 52 bpm as your resting heart rate?")).toBeInTheDocument();
  });

  it("'Not now' remembers the entry for this user and hides the card", () => {
    render(<RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />);
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(localStorage.getItem(KEY)).toBe("b9");
    expect(screen.queryByText(/Use 52 bpm/)).toBeNull();
  });

  it("stays hidden for a dismissed entry, and shows again for a newer one", () => {
    localStorage.setItem(KEY, "b9");
    const { unmount } = render(
      <RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />,
    );
    expect(screen.queryByText(/Use 52 bpm/)).toBeNull();
    unmount();
    render(<RhrSuggestion userId="u1" suggestion={{ entryId: "b10", value: 50 }} />);
    expect(screen.getByText("Use 50 bpm as your resting heart rate?")).toBeInTheDocument();
  });

  it("shows a newer reading that arrives after 'Not now' without a page reload", () => {
    const { rerender } = render(
      <RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    rerender(<RhrSuggestion userId="u1" suggestion={{ entryId: "b10", value: 50 }} />);
    expect(screen.getByRole("button", { name: "Use 50 bpm" })).toBeInTheDocument();
  });

  it("accepting saves it and re-checks past runs", async () => {
    acceptRestingHr.mockResolvedValue({ ok: true, totalRuns: 37 });
    render(<RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Use 52 bpm" }));
    });
    expect(acceptRestingHr).toHaveBeenCalledWith(52);
    expect(screen.getByText("Resting heart rate set to 52 bpm.")).toBeInTheDocument();
    expect(screen.getByText("recheck 37 auto")).toBeInTheDocument();
  });

  it("says when saving failed", async () => {
    acceptRestingHr.mockResolvedValue({ ok: false, totalRuns: 0 });
    render(<RhrSuggestion userId="u1" suggestion={{ entryId: "b9", value: 52 }} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Use 52 bpm" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save it. Try again.");
  });
});
