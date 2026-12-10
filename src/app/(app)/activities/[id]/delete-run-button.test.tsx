import { act, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteActivity = vi.fn();
vi.mock("./delete-action", () => ({ deleteActivity: (id: string) => deleteActivity(id) }));

import { DeleteRunButton } from "./delete-run-button";

const QUESTION =
  "Delete this run? This removes the run, its analysis and its original file. It cannot be undone.";

beforeEach(() => deleteActivity.mockReset());

describe("DeleteRunButton", () => {
  it("asks before deleting", () => {
    render(<DeleteRunButton id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.getByText(QUESTION)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    expect(deleteActivity).not.toHaveBeenCalled();
  });

  it("Cancel closes the question", () => {
    render(<DeleteRunButton id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(QUESTION)).toBeNull();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  it("Delete run calls the action with the id and shows it is working", async () => {
    let finish!: (v: { error: string }) => void;
    deleteActivity.mockReturnValue(new Promise((r) => (finish = r)));
    render(<DeleteRunButton id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete run" }));
    });
    expect(deleteActivity).toHaveBeenCalledWith("r1");
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await act(async () => finish({ error: "x" }));
  });

  it("shows the error", async () => {
    deleteActivity.mockResolvedValue({ error: "Could not delete the run. Try again." });
    render(<DeleteRunButton id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Delete run" }));
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not delete the run. Try again.");
  });

  it("has no accessibility violations with the question open", async () => {
    const { container } = render(<DeleteRunButton id="r1" />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
