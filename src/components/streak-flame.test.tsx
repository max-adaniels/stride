import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const reduced = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/motion", () => ({ usePrefersReducedMotion: () => reduced.on }));

import { StreakFlame } from "./streak-flame";

beforeEach(() => {
  reduced.on = false;
});

describe("StreakFlame", () => {
  it("grows in and flickers slowly", () => {
    const { container } = render(<StreakFlame size="medium" />);
    expect(container.querySelector("svg")).toHaveClass("flame-grow", "flicker");
  });

  it("stays still under reduced motion", () => {
    reduced.on = true;
    const { container } = render(<StreakFlame size="medium" />);
    expect(container.querySelector("svg")).not.toHaveClass("flicker");
    expect(container.querySelector("svg")).not.toHaveClass("flame-grow");
  });

  it("draws nothing for no streak", () => {
    const { container } = render(<StreakFlame size="none" />);
    expect(container).toBeEmptyDOMElement();
  });
});
