import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const register = vi.fn();
vi.mock("./actions", () => ({ register: (...a: unknown[]) => register(...a) }));

import { RegisterForm } from "./register-form";

beforeEach(() => register.mockReset());

const submit = async () => {
  await userEvent.type(screen.getByLabelText("Email"), "new@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "long enough");
  await userEvent.type(screen.getByLabelText("Confirm password"), "long enough");
  await userEvent.click(screen.getByRole("button", { name: "Create account" }));
};

describe("RegisterForm", () => {
  it("asks for email, a new password twice, and links back to sign in", () => {
    render(<RegisterForm />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute(
      "autocomplete",
      "new-password",
    );
    expect(screen.getByLabelText("Password")).toHaveAttribute("minlength", "8");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
  });

  it("shows field errors next to their fields", async () => {
    register.mockResolvedValue({
      status: "error",
      fieldErrors: { confirm: "Passwords don't match." },
      email: "new@example.com",
    });
    render(<RegisterForm />);
    await submit();
    expect(await screen.findByText("Passwords don't match.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute(
      "aria-describedby",
      "confirm-error",
    );
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Email")).toHaveValue("new@example.com");
  });

  it("shows a form-wide message such as the rate limit", async () => {
    register.mockResolvedValue({
      status: "error",
      message: "Too many attempts. Try again in a few minutes.",
    });
    render(<RegisterForm />);
    await submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many attempts");
  });

  it("tells the new user to check their email", async () => {
    register.mockResolvedValue({ status: "sent", email: "new@example.com" });
    render(<RegisterForm />);
    await submit();
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/We sent a confirmation link to/)).toHaveTextContent("new@example.com");
  });
});
