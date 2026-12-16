import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reduced = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/motion", () => ({ usePrefersReducedMotion: () => reduced.on }));

import { CountUp } from "./count-up";

const digits = (el: HTMLElement) => el.getAttribute("data-count");

beforeEach(() => {
  reduced.on = false;
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});
afterEach(() => vi.useRealTimers());

describe("CountUp", () => {
  it("gives the final value as text straight away", () => {
    render(<CountUp value={8430} format="km2" />);
    expect(screen.getByText("8.43 km")).toBeInTheDocument();
  });

  it("counts up from zero, then shows the final value after 700 ms", () => {
    render(<CountUp value={8430} format="km2" />);
    const el = screen.getByText("8.43 km");
    expect(digits(el)).toBe("0.00 km");
    act(() => vi.advanceTimersByTime(350));
    const mid = Number(digits(el)!.replace(" km", ""));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(8.43);
    act(() => vi.advanceTimersByTime(400));
    expect(digits(el)).toBeNull();
    expect(el).toHaveTextContent("8.43 km");
  });

  it("shows the final value at once under reduced motion", () => {
    reduced.on = true;
    render(<CountUp value={8430} format="km2" />);
    expect(digits(screen.getByText("8.43 km"))).toBeNull();
  });

  it("shows the fallback for no value, and never animates it", () => {
    render(<CountUp value={null} format="pace" />);
    expect(digits(screen.getByText("—"))).toBeNull();
  });

  it("shows zero as zero, never NaN", () => {
    const { container } = render(<CountUp value={0} format="km2" />);
    expect(screen.getByText("0.00 km")).toBeInTheDocument();
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("can drop the unit, for tiles that set it separately", () => {
    render(<CountUp value={342} format="pace" part="number" />);
    expect(screen.getByText("5:42")).toBeInTheDocument();
  });

  it("formats durations and whole counts", () => {
    render(
      <>
        <CountUp value={2530} format="duration" />
        <CountUp value={3} format="int" />
      </>,
    );
    expect(screen.getByText("42:10")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });
});
