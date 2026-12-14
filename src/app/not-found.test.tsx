import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import NotFound from "./not-found";

it("says the page does not exist and links back to the Dashboard", () => {
  render(<NotFound />);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("We couldn’t find that page");
  expect(screen.getByRole("link", { name: "Go to the Dashboard" })).toHaveAttribute("href", "/");
});
