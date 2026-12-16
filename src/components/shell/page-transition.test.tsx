import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

const path = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.value }));
// Stand-in for React's ViewTransition that shows the props it was given.
vi.mock("@/components/view-transition", () => ({
  ViewTransition: ({
    name,
    update,
    children,
  }: {
    name?: string;
    update?: string;
    children: React.ReactNode;
  }) => (
    <div data-testid="vt" data-name={name} data-update={update}>
      {children}
    </div>
  ),
}));

import { PageTransition } from "./page-transition";

let mounts = 0;
function Page() {
  useEffect(() => {
    mounts += 1;
  }, []);
  return <p>page</p>;
}

describe("PageTransition", () => {
  it("animates a change of page but not an update inside the same page", () => {
    render(
      <PageTransition>
        <Page />
      </PageTransition>,
    );
    const vt = screen.getByTestId("vt");
    expect(vt).toHaveAttribute("data-name", "page");
    // A save, refresh or filter change on the same page is an update: no page animation.
    expect(vt).toHaveAttribute("data-update", "none");
  });

  it("starts a new boundary for each path, so a navigation is a page change", () => {
    mounts = 0;
    path.value = "/activities";
    const { rerender } = render(
      <PageTransition>
        <Page />
      </PageTransition>,
    );
    rerender(
      <PageTransition>
        <Page />
      </PageTransition>,
    );
    expect(mounts).toBe(1);
    path.value = "/trends";
    rerender(
      <PageTransition>
        <Page />
      </PageTransition>,
    );
    expect(mounts).toBe(2);
    path.value = "/";
  });
});
