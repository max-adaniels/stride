import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FiltersForm } from "./filters-form";

describe("FiltersForm", () => {
  it("has labelled fields and a clear link", () => {
    render(<FiltersForm initial={{ limit: 30, q: "park", runType: "easy" }} />);
    expect(screen.getByLabelText("Search")).toHaveValue("park");
    expect(screen.getByLabelText("Run type")).toHaveValue("easy");
    for (const label of ["From", "To", "Min distance (km)", "Max distance (km)", "Source"]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
      "href",
      "/activities",
    );
  });
});
