import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pickViewTransition } from "./view-transition";

const Stable = () => null;
const Unstable = () => null;

describe("pickViewTransition", () => {
  it("uses React's ViewTransition when it is exported", () => {
    expect(pickViewTransition({ ViewTransition: Stable, unstable_ViewTransition: Unstable })).toBe(
      Stable,
    );
  });

  it("falls back to unstable_ViewTransition, which is all Next's bundled React exports", () => {
    expect(pickViewTransition({ unstable_ViewTransition: Unstable })).toBe(Unstable);
  });

  it("renders the children unchanged when React has neither", () => {
    const Passthrough = pickViewTransition({});
    render(
      <Passthrough name="page">
        <p>Content</p>
      </Passthrough>,
    );
    expect(screen.getByText("Content")).toBeInTheDocument();
  });
});
