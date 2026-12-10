import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ActivitiesError from "./error";

it("tells the owner their data is safe and offers a retry", () => {
  const reset = vi.fn();
  render(<ActivitiesError error={new Error("boom")} reset={reset} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(reset).toHaveBeenCalled();
});
