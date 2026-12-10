import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ProfileHints } from "@/lib/activity/types";
import type { ApplyResult } from "./actions";
import { WatchCard } from "./watch-card";

const hints = { maxHr: 200, restingHr: 60, weightKg: 70.1, heightCm: 175, sex: "male" as const };

async function use(result: ApplyResult, h: ProfileHints = hints) {
  render(<WatchCard hints={h} apply={vi.fn().mockResolvedValue(result)} onClose={vi.fn()} />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Use these" }));
  });
}

describe("WatchCard", () => {
  it("no longer says weight is not saved", () => {
    render(<WatchCard hints={hints} apply={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByTestId("watch-card")).not.toHaveTextContent(/not saved yet/);
  });

  it("says the weight was added", async () => {
    await use({ ok: true, weight: "added" });
    expect(screen.getByText("Saved to your settings.")).toBeInTheDocument();
    expect(screen.getByText("Weight added to your body log.")).toBeInTheDocument();
  });

  it("says a weight was already logged today", async () => {
    await use({ ok: true, weight: "exists" });
    expect(screen.getByText("You already logged weight today.")).toBeInTheDocument();
  });

  it("says an out-of-range weight was not added", async () => {
    await use({ ok: true, weight: "out_of_range" });
    expect(
      screen.getByText("Watch weight is outside 30–300 kg, so it was not added."),
    ).toBeInTheDocument();
  });

  it("with only a weight, does not claim settings were saved", async () => {
    await use(
      { ok: true, weight: "added" },
      { maxHr: null, restingHr: null, weightKg: 70.1, heightCm: null, sex: null },
    );
    expect(screen.queryByText("Saved to your settings.")).toBeNull();
    expect(screen.getByText("Weight added to your body log.")).toBeInTheDocument();
  });
});
