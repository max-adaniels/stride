import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saveManualRun = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ saveManualRun }));

import { NewRunForm } from "./new-run-form";

beforeEach(() => saveManualRun.mockReset());

describe("NewRunForm", () => {
  it("shows pace live as distance and time are typed", async () => {
    render(<NewRunForm today="2026-11-07" />);
    await userEvent.type(screen.getByLabelText(/distance/i), "5");
    await userEvent.type(screen.getByLabelText(/^time taken/i), "25:00");
    expect(screen.getByTestId("pace")).toHaveTextContent("5:00 /km");
  });
  it("shows no pace until both are valid", async () => {
    render(<NewRunForm today="2026-11-07" />);
    await userEvent.type(screen.getByLabelText(/distance/i), "5");
    expect(screen.getByTestId("pace")).not.toHaveTextContent("/km");
  });
  it("shows inline errors and keeps the entered values after a server error", async () => {
    saveManualRun.mockResolvedValue({
      status: "error",
      fieldErrors: { distanceKm: "Distance must be above zero" },
      values: {
        date: "2026-11-07",
        time: "06:30",
        distanceKm: "0",
        duration: "25:00",
        notes: "keep me",
      },
    });
    render(<NewRunForm today="2026-11-07" />);
    await userEvent.click(screen.getByRole("button", { name: /save run/i }));
    expect(await screen.findByText("Distance must be above zero")).toBeInTheDocument();
    // The form restores typed values in an effect after the error renders, so wait for them.
    await waitFor(() => expect(screen.getByLabelText(/distance/i)).toHaveValue(0));
    await waitFor(() => expect(screen.getByLabelText(/notes/i)).toHaveValue("keep me"));
  });
  it("shows a form-level error", async () => {
    saveManualRun.mockResolvedValue({
      status: "error",
      formError: "You already have a run at that time and duration",
      values: {},
    });
    render(<NewRunForm today="2026-11-07" />);
    await userEvent.click(screen.getByRole("button", { name: /save run/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/already have a run/i);
  });
});
