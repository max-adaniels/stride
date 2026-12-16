import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signIn = vi.fn();
const resendConfirmation = vi.fn();
vi.mock("./actions", () => ({
  signIn: (...a: unknown[]) => signIn(...a),
  resendConfirmation: (...a: unknown[]) => resendConfirmation(...a),
}));

import { LoginForm } from "./login-form";

beforeEach(() => {
  signIn.mockReset();
  resendConfirmation.mockReset();
});

const submit = async () => {
  await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "pw123456");
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

describe("LoginForm", () => {
  it("starts with email, password, a sign-in button and links to register and reset", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Forgot password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("disables the button while signing in", async () => {
    let finish!: (s: { status: "error" }) => void;
    signIn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<LoginForm />);
    await submit();
    await waitFor(() => expect(screen.getByRole("button", { name: /signing in/i })).toBeDisabled());
    await act(async () => finish({ status: "error" }));
  });

  it("shows the action's message", async () => {
    signIn.mockResolvedValue({ status: "error", message: "Email or password is wrong." });
    render(<LoginForm />);
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is wrong.");
  });

  it("keeps the typed email after a failed sign-in", async () => {
    signIn.mockResolvedValue({
      status: "error",
      message: "Email or password is wrong.",
      email: "a@example.com",
    });
    render(<LoginForm />);
    await submit();
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Email")).toHaveValue("a@example.com");
  });

  it("explains an expired link", () => {
    render(<LoginForm error="expired" />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "That link has expired or was already used.",
    );
  });

  it("offers to resend the confirmation for an unconfirmed account", async () => {
    signIn.mockResolvedValue({ status: "unconfirmed", email: "a@example.com" });
    resendConfirmation.mockResolvedValue({ status: "sent" });
    render(<LoginForm />);
    await submit();
    expect(
      await screen.findByText("Confirm your email first. Check your inbox for the link."),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Resend confirmation email" }));
    expect(await screen.findByText("Sent. Check your email.")).toBeInTheDocument();
    const sent = resendConfirmation.mock.calls[0][1] as FormData;
    expect(sent.get("email")).toBe("a@example.com");
  });
});
