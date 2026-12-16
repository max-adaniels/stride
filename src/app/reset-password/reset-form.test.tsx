import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const updatePassword = vi.fn();
vi.mock("./actions", () => ({ updatePassword: (...a: unknown[]) => updatePassword(...a) }));

import { ResetForm } from "./reset-form";

beforeEach(() => updatePassword.mockReset());

describe("ResetForm", () => {
  it("asks for the new password twice", () => {
    render(<ResetForm />);
    expect(screen.getByLabelText("New password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    expect(screen.getByRole("button", { name: "Save password" })).toBeEnabled();
  });

  it("shows field errors and form messages", async () => {
    updatePassword.mockResolvedValue({
      status: "error",
      message: "Could not save the password. Try again.",
      fieldErrors: { password: "Use at least 8 characters." },
    });
    render(<ResetForm />);
    await userEvent.type(screen.getByLabelText("New password"), "short");
    await userEvent.type(screen.getByLabelText("Confirm password"), "short");
    await userEvent.click(screen.getByRole("button", { name: "Save password" }));
    expect(await screen.findByText("Use at least 8 characters.")).toBeInTheDocument();
    expect(screen.getByText("Could not save the password. Try again.")).toBeInTheDocument();
  });
});
