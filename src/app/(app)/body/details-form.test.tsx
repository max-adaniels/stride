import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const saveBodyDetails = vi.fn();
vi.mock("./actions", () => ({ saveBodyDetails: (...a: unknown[]) => saveBodyDetails(...a) }));

import { DetailsForm } from "./details-form";

afterEach(() => vi.restoreAllMocks());

describe("DetailsForm", () => {
  it("keeps the chosen sex after saving (the form is never reset)", async () => {
    saveBodyDetails.mockResolvedValue({ status: "saved", savedAt: 1 });
    const reset = vi.spyOn(HTMLFormElement.prototype, "reset");
    render(<DetailsForm heightCm={178} sex={null} />);
    fireEvent.change(screen.getByLabelText("Sex (optional)"), { target: { value: "female" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    });
    expect(saveBodyDetails).toHaveBeenCalledTimes(1);
    const sent = saveBodyDetails.mock.calls[0][1] as FormData;
    expect(sent.get("sex")).toBe("female");
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Sex (optional)")).toHaveValue("female");
  });
});
