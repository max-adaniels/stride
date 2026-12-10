import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { expect, it } from "vitest";

it("axe really reports a violation (guards against a vacuous a11y suite)", async () => {
  // Deliberately missing alt text: axe must flag it.
  // eslint-disable-next-line jsx-a11y/alt-text, @next/next/no-img-element
  const { container } = render(<img src="x.png" />);
  const results = await axe(container);
  expect(results.violations.length).toBeGreaterThan(0);
});
