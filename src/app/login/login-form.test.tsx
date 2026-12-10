import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sendSignInLink = vi.fn();
vi.mock("./actions", () => ({ sendSignInLink: (...args: unknown[]) => sendSignInLink(...args) }));

import { LoginForm } from "./login-form";

beforeEach(() => sendSignInLink.mockReset());

const submit = async (email: string) => {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.click(screen.getByRole("button", { name: /send sign-in link/i }));
};

describe("LoginForm", () => {
  it("starts empty with a send button", () => {
    render(<LoginForm />);
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("disables the button while sending", async () => {
    let finish!: (s: { status: "error" }) => void;
    sendSignInLink.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<LoginForm />);
    await submit("owner@example.com");
    await waitFor(() => expect(screen.getByRole("button", { name: /sending/i })).toBeDisabled());
    // Settle the action so a pending transition does not leak into later tests.
    await act(async () => finish({ status: "error" }));
  });

  it("shows Check your email, then returns to the form on 'Use a different email'", async () => {
    sendSignInLink.mockResolvedValue({ status: "sent", email: "owner@example.com" });
    render(<LoginForm />);
    await submit("owner@example.com");
    expect(await screen.findByText("Check your email")).toBeInTheDocument();
    expect(screen.getByText(/owner@example\.com/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Use a different email" }));
    expect(screen.getByLabelText("Email")).toHaveValue("");
    expect(screen.queryByText("Check your email")).not.toBeInTheDocument();
  });

  it("shows the neutral error when sending fails", async () => {
    sendSignInLink.mockResolvedValue({ status: "error" });
    render(<LoginForm />);
    await submit("someone@else.com");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not send a link to that address",
    );
  });

  it("explains an expired link and offers to resend", () => {
    render(<LoginForm error="expired" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/expired or was already used/i);
    expect(screen.getByRole("button", { name: "Send sign-in link" })).toBeEnabled();
  });

  it("shows the neutral error after a non-owner was signed out", () => {
    render(<LoginForm error="not-allowed" />);
    expect(screen.getByRole("alert")).toHaveTextContent("We could not send a link to that address");
  });
});
