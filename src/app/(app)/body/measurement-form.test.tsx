import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const saveMeasurement = vi.fn();
vi.mock("./actions", () => ({ saveMeasurement: (...a: unknown[]) => saveMeasurement(...a) }));

import { MeasurementForm } from "./measurement-form";

describe("MeasurementForm", () => {
  it("adds with today's date, a max date and no id", () => {
    render(<MeasurementForm today="2026-12-09" />);
    const form = screen.getByRole("form", { name: "Add measurement" });
    const date = screen.getByLabelText("Date");
    expect(date).toHaveValue("2026-12-09");
    expect(date).toHaveAttribute("max", "2026-12-09");
    expect(form.querySelector('input[name="id"]')).toHaveValue("");
    expect(screen.getByLabelText("Weight (kg)")).toBeRequired();
    expect(screen.getByRole("button", { name: "Add measurement" })).toBeInTheDocument();
  });

  it("edit mode pre-fills values and carries the id", () => {
    render(
      <MeasurementForm
        today="2026-12-09"
        entry={{
          id: "b9",
          measuredOn: "2026-12-01",
          weightKg: 72.5,
          bodyFatPct: 18.2,
          restingHr: 52,
          note: "after holiday",
        }}
      />,
    );
    const form = screen.getByRole("form", { name: "Edit measurement" });
    expect(form.querySelector('input[name="id"]')).toHaveValue("b9");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01");
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("72.5");
    expect(screen.getByLabelText("Body fat (%) (optional)")).toHaveValue("18.2");
    expect(screen.getByLabelText("Resting heart rate (optional)")).toHaveValue("52");
    expect(screen.getByLabelText("Note (optional)")).toHaveValue("after holiday");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  it("clears the add form after a save but keeps the chosen date", async () => {
    saveMeasurement.mockResolvedValue({ status: "saved", savedAt: 1 });
    render(<MeasurementForm today="2026-12-09" />);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Weight (kg)"), { target: { value: "70.4" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add measurement" }));
    });
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("");
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01");
  });

  it("closes the edit form after a save", async () => {
    saveMeasurement.mockResolvedValue({ status: "saved", savedAt: 2 });
    const onDone = vi.fn();
    render(
      <MeasurementForm
        today="2026-12-09"
        entry={{
          id: "e1",
          measuredOn: "2026-12-01",
          weightKg: 72.5,
          bodyFatPct: null,
          restingHr: null,
          note: null,
        }}
        onDone={onDone}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe("MeasurementForm errors", () => {
  it("shows the action's own message, such as the rate limit", async () => {
    saveMeasurement.mockResolvedValue({
      status: "error",
      formError: "Too many attempts. Try again in a few minutes.",
    });
    render(<MeasurementForm today="2026-12-09" />);
    fireEvent.change(screen.getByLabelText("Weight (kg)"), { target: { value: "70" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add measurement" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in a few minutes.",
    );
  });
});
