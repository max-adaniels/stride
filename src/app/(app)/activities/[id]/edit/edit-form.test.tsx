import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("./actions", () => ({ saveActivityEdit: vi.fn() }));

import { EditForm } from "./edit-form";

const base = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Morning run",
  run_type: "easy" as const,
  perceived_effort: 6,
  notes: "Felt good",
  source: "fit",
};

describe("EditForm", () => {
  it("shows the current values", () => {
    render(<EditForm activity={base} />);
    expect(screen.getByLabelText("Name")).toHaveValue("Morning run");
    expect(screen.getByLabelText("Run type")).toHaveValue("easy");
    expect(screen.getByLabelText("Effort (1 to 10)")).toHaveValue(6);
    expect(screen.getByLabelText("Notes")).toHaveValue("Felt good");
  });

  it("has one primary Save button and a Cancel link back to the run", () => {
    render(<EditForm activity={base} />);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      `/activities/${base.id}`,
    );
  });

  it("does not offer measured numbers for imported runs", () => {
    render(<EditForm activity={base} />);
    expect(screen.queryByLabelText(/distance/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/time taken/i)).not.toBeInTheDocument();
  });
});
