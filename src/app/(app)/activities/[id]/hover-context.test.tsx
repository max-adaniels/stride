import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HoverProvider, useHover } from "./hover-context";

function Probe() {
  const { hoverDistM, setHoverDistM } = useHover();
  return (
    <>
      <p data-testid="value">{hoverDistM === null ? "none" : hoverDistM}</p>
      <button onClick={() => setHoverDistM(1234)}>set</button>
      <button onClick={() => setHoverDistM(null)}>clear</button>
    </>
  );
}

function KmProbe() {
  const { selectedKm, setSelectedKm } = useHover();
  return (
    <>
      <p data-testid="km">{selectedKm === null ? "none" : selectedKm}</p>
      <button onClick={() => setSelectedKm(3)}>pick 3</button>
      <button onClick={() => setSelectedKm(null)}>unpick</button>
    </>
  );
}

describe("HoverProvider", () => {
  it("starts empty and shares updates", () => {
    render(
      <HoverProvider>
        <Probe />
      </HoverProvider>,
    );
    expect(screen.getByTestId("value")).toHaveTextContent("none");
    act(() => screen.getByText("set").click());
    expect(screen.getByTestId("value")).toHaveTextContent("1234");
    act(() => screen.getByText("clear").click());
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });

  it("works without a provider so a lone component never crashes", () => {
    render(<Probe />);
    expect(screen.getByTestId("value")).toHaveTextContent("none");
  });

  it("shares the selected kilometre, starting empty", () => {
    render(
      <HoverProvider>
        <KmProbe />
      </HoverProvider>,
    );
    expect(screen.getByTestId("km")).toHaveTextContent("none");
    act(() => screen.getByText("pick 3").click());
    expect(screen.getByTestId("km")).toHaveTextContent("3");
    act(() => screen.getByText("unpick").click());
    expect(screen.getByTestId("km")).toHaveTextContent("none");
  });

  it("ignores selection changes without a provider", () => {
    render(<KmProbe />);
    act(() => screen.getByText("pick 3").click());
    expect(screen.getByTestId("km")).toHaveTextContent("none");
  });
});
