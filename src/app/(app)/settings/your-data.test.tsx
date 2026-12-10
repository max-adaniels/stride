import { act, fireEvent, render, screen } from "@testing-library/react";
import { axe } from "vitest-axe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const collectExport = vi.fn();
const buildZip = vi.fn();
const deleteEverything = vi.fn();
vi.mock("@/lib/data/export-read", () => ({
  collectExport: (...a: unknown[]) => collectExport(...a),
}));
vi.mock("@/lib/data/export-files", () => ({ buildZip: (...a: unknown[]) => buildZip(...a) }));
vi.mock("./data-actions", () => ({ deleteEverything: (w: string) => deleteEverything(w) }));
vi.mock("@/lib/supabase/client", () => ({ createSupabaseBrowserClient: () => ({}) }));

import { YourData } from "./your-data";

const PANEL =
  "This deletes all your runs, body entries, settings and original files. Your sign-in stays. Type DELETE to confirm.";
let createObjectURL: ReturnType<typeof vi.fn>;
let clicked: HTMLAnchorElement[];
let connectedAtClick: boolean[];

beforeEach(() => {
  collectExport.mockReset();
  buildZip.mockReset().mockReturnValue(new Uint8Array([1]));
  deleteEverything.mockReset();
  createObjectURL = vi.fn(() => "blob:x");
  URL.createObjectURL = createObjectURL as never;
  URL.revokeObjectURL = vi.fn();
  clicked = [];
  connectedAtClick = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    clicked.push(this);
    connectedAtClick.push(this.isConnected);
  });
});
afterEach(() => vi.restoreAllMocks());

const exportButton = () => screen.getByRole("button", { name: "Export my data" });

describe("YourData export", () => {
  it("exports and saves the zip", async () => {
    let finish!: (v: unknown) => void;
    collectExport.mockImplementation((_db, _u, _t, onProgress: (s: string) => void) => {
      onProgress("Reading your data…");
      return new Promise((r) => (finish = r));
    });
    render(<YourData userId="u1" today="2026-12-10" />);
    await act(async () => fireEvent.click(exportButton()));
    expect(exportButton()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Reading your data…");
    expect(collectExport.mock.calls[0][1]).toBe("u1");
    await act(async () => finish({ files: { "a.txt": "a" }, missing: 0 }));
    expect(screen.getByRole("status")).toHaveTextContent("Export ready.");
    expect(clicked).toHaveLength(1);
    expect(clicked[0].download).toBe("stride-export-2026-12-10.zip");
    expect(exportButton()).toBeEnabled();
  });

  it.each([
    [2, "Export ready. 2 original files could not be added; README.txt lists them."],
    [1, "Export ready. 1 original file could not be added; README.txt lists it."],
  ])("says when %i originals are missing", async (missing, text) => {
    collectExport.mockResolvedValue({ files: {}, missing });
    render(<YourData userId="u1" today="2026-12-10" />);
    await act(async () => fireEvent.click(exportButton()));
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it("shows the error and saves nothing", async () => {
    collectExport.mockRejectedValue(new Error("boom"));
    render(<YourData userId="u1" today="2026-12-10" />);
    await act(async () => fireEvent.click(exportButton()));
    expect(screen.getByRole("status")).toHaveTextContent("Could not export your data. Try again.");
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(exportButton()).toBeEnabled();
  });
});

describe("YourData delete everything", () => {
  const open = () => fireEvent.click(screen.getByRole("button", { name: "Delete everything" }));
  const submit = () =>
    screen
      .getAllByRole("button", { name: "Delete everything" })
      .find((b) => b.getAttribute("type") === "submit")!;

  it("needs the exact word", async () => {
    deleteEverything.mockResolvedValue({ error: "" });
    render(<YourData userId="u1" today="2026-12-10" />);
    open();
    expect(screen.getByText(PANEL)).toBeInTheDocument();
    const input = screen.getByLabelText("Type DELETE to confirm");
    expect(submit()).toBeDisabled();
    fireEvent.change(input, { target: { value: "delete" } });
    expect(submit()).toBeDisabled();
    fireEvent.change(input, { target: { value: "DELETE" } });
    expect(submit()).toBeEnabled();
    await act(async () => fireEvent.click(submit()));
    expect(deleteEverything).toHaveBeenCalledWith("DELETE");
  });

  it("Cancel closes the panel", () => {
    render(<YourData userId="u1" today="2026-12-10" />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(PANEL)).toBeNull();
  });

  it("shows a delete error", async () => {
    deleteEverything.mockResolvedValue({ error: "Could not delete everything. Try again." });
    render(<YourData userId="u1" today="2026-12-10" />);
    open();
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), {
      target: { value: "DELETE" },
    });
    await act(async () => fireEvent.click(submit()));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not delete everything. Try again.");
  });

  it("has no accessibility violations with the panel open", async () => {
    const { container } = render(<YourData userId="u1" today="2026-12-10" />);
    open();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe("YourData download link", () => {
  it("clicks a link that is on the page and keeps the file URL alive after the click", async () => {
    collectExport.mockResolvedValue({ files: {}, missing: 0 });
    render(<YourData userId="u1" today="2026-12-10" />);
    await act(async () => fireEvent.click(exportButton()));
    expect(connectedAtClick).toEqual([true]);
    expect(clicked[0].isConnected).toBe(false);
    // Firefox and Safari can cancel a download whose URL is revoked in the same tick.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });
});
