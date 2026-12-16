import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requestPasswordReset = vi.fn();
vi.mock("./actions", () => ({
  requestPasswordReset: (...a: unknown[]) => requestPasswordReset(...a),
}));

import { ForgotForm } from "./forgot-form";

beforeEach(() => requestPasswordReset.mockReset());

const submit = async () => {
  await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
  await userEvent.click(screen.getByRole("button", { name: "Send reset link" }));
};

describe("ForgotForm", () => {
  it("says a link was sent if the account exists", async () => {
    requestPasswordReset.mockResolvedValue({ status: "sent" });
    render(<ForgotForm />);
    await submit();
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(
      screen.getByText("If an account exists for that email, we sent a link."),
    ).toBeInTheDocument();
  });

  it("shows the rate-limit message", async () => {
    requestPasswordReset.mockResolvedValue({
      status: "error",
      message: "Too many attempts. Try again in a few minutes.",
    });
    render(<ForgotForm />);
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it("links back to sign in", () => {
    render(<ForgotForm />);
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/login");
  });
});
