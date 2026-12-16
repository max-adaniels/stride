import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stand-in for the view-transition wrapper that shows the name it was given.
vi.mock("@/components/view-transition", () => ({
  ViewTransition: ({ name, children }: { name?: string; children: React.ReactNode }) => (
    <div data-vt-name={name}>{children}</div>
  ),
}));

import { AuthCard } from "./auth-card";

describe("AuthCard", () => {
  it("names its card auth-card, so moving between sign-in pages morphs it", () => {
    render(
      <AuthCard title="Sign in">
        <p>Form</p>
      </AuthCard>,
    );
    const heading = screen.getByRole("heading", { level: 1, name: "Sign in" });
    expect(heading.closest("[data-vt-name]")).toHaveAttribute("data-vt-name", "auth-card");
  });

  it("sits on the drifting theme backdrop", () => {
    render(
      <AuthCard title="Sign in">
        <p>Form</p>
      </AuthCard>,
    );
    expect(screen.getByRole("main")).toHaveClass("auth-backdrop");
  });
});
