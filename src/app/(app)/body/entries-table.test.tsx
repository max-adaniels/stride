import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BodyEntry } from "@/lib/body/types";

vi.mock("./actions", () => ({ saveMeasurement: vi.fn(), deleteMeasurement: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { EntriesTable } from "./entries-table";

const entry = (id: string, measuredOn: string): BodyEntry => ({
  id,
  measuredOn,
  weightKg: 70,
  bodyFatPct: null,
  restingHr: null,
  note: null,
});
const row = (date: RegExp) => screen.getByRole("rowheader", { name: date }).closest("tr");

describe("EntriesTable", () => {
  it("slides in an entry added after the table opened, and only that one", () => {
    const first = [entry("a", "2026-12-01")];
    const { rerender } = render(<EntriesTable entries={first} today="2026-12-09" />);
    expect(row(/1 Dec/)).not.toHaveClass("entry-new");
    rerender(<EntriesTable entries={[entry("b", "2026-12-08"), ...first]} today="2026-12-09" />);
    expect(row(/8 Dec/)).toHaveClass("entry-new");
    expect(row(/1 Dec/)).not.toHaveClass("entry-new");
  });
});
