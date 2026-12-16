import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkerIn, WorkerOut } from "@/lib/import/worker-controller";

const applyWatchProfile = vi.fn();
vi.mock("./actions", () => ({ applyWatchProfile: (...a: unknown[]) => applyWatchProfile(...a) }));

const picker = vi.hoisted(() => ({ supported: true }));
vi.mock("@/lib/import/watch-folder", async (orig) => ({
  ...(await orig<typeof import("@/lib/import/watch-folder")>()),
  supportsDirectoryPicker: () => picker.supported,
  loadHandle: async () => null,
  loadSeen: async () => new Set<string>(),
  markSeen: async () => {},
}));

import { ImportClient } from "./import-client";

class FakeWorker {
  sent: WorkerIn[] = [];
  terminated = false;
  onmessage: ((e: MessageEvent<WorkerOut>) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  postMessage(m: WorkerIn) {
    this.sent.push(m);
  }
  terminate() {
    this.terminated = true;
  }
  emit(m: WorkerOut) {
    act(() => this.onmessage?.({ data: m } as MessageEvent<WorkerOut>));
  }
}

let worker: FakeWorker;
const renderClient = () =>
  render(<ImportClient createWorker={() => (worker = new FakeWorker())} />);
const fit = (name = "a.fit") => new File(["x"], name);
const summary = (o = {}) => ({
  jobId: "job-7",
  total: 1,
  imported: 1,
  duplicates: 0,
  failed: 0,
  cancelled: false,
  ...o,
});

beforeEach(() => {
  picker.supported = true;
  applyWatchProfile.mockReset().mockResolvedValue({ ok: true, weight: "added" });
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => vi.restoreAllMocks());

describe("Import page", () => {
  it("shows three method tabs, each with its own step-by-step help", async () => {
    renderClient();
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["From my watch (USB)", "From Garmin Connect (zip)", "Single files"]);
    expect(screen.getByRole("tabpanel")).toHaveTextContent(/plug in your watch/i);
    await userEvent.click(screen.getByRole("tab", { name: /garmin connect/i }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent(/export original/i);
    expect(screen.getByRole("tabpanel")).toHaveTextContent(/export your data/i);
    await userEvent.click(screen.getByRole("tab", { name: /single files/i }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent(/\.fit/);
  });

  it("links to manual entry", () => {
    renderClient();
    expect(screen.getByRole("link", { name: /add a run manually/i })).toHaveAttribute(
      "href",
      "/activities/new",
    );
  });

  it("offers the folder picker where supported", () => {
    renderClient();
    expect(screen.getByRole("button", { name: /choose watch folder/i })).toBeInTheDocument();
  });

  it("explains the missing folder picker and offers the file picker instead", () => {
    picker.supported = false;
    renderClient();
    expect(screen.queryByRole("button", { name: /choose watch folder/i })).not.toBeInTheDocument();
    expect(screen.getByText(/chrome or edge on a computer/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/choose files/i)).toBeInTheDocument();
  });

  it("starts an import in the worker when files are chosen, with a progress bar and Cancel", async () => {
    renderClient();
    await userEvent.click(screen.getByRole("tab", { name: /single files/i }));
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit("a.fit"), fit("b.fit")]);
    expect(worker.sent[0]).toMatchObject({ type: "start", method: "files" });
    expect((worker.sent[0] as Extract<WorkerIn, { type: "start" }>).files).toHaveLength(2);
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    worker.emit({ type: "progress", processed: 1, current: "a.fit" });
    expect(screen.getByRole("status")).toHaveTextContent(/1 file/i);
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(worker.sent.at(-1)).toEqual({ type: "cancel" });
  });

  it("uses the zip method when the dropped files are all zips", () => {
    renderClient();
    const zone = screen.getByTestId("drop-zone");
    fireEvent.drop(zone, { dataTransfer: { files: [new File(["z"], "export.zip")] } });
    expect(worker.sent[0]).toMatchObject({ type: "start", method: "zip" });
  });

  it("lists each file's result and the summary counts, with failure reasons", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1" },
    });
    worker.emit({
      type: "result",
      result: { file: "b.fit", status: "duplicate", reason: "same file" },
    });
    worker.emit({
      type: "result",
      result: { file: "c.fit", status: "failed", reason: "Not a valid FIT file" },
    });
    worker.emit({
      type: "done",
      summary: summary({ total: 3, imported: 1, duplicates: 1, failed: 1 }),
    });
    const rows = within(screen.getByRole("list", { name: /import results/i })).getAllByRole(
      "listitem",
    );
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/imported/i);
    expect(rows[1]).toHaveTextContent(/already imported/i);
    expect(within(rows[2]).getByText(/failed/i)).toBeInTheDocument();
    expect(rows[2].querySelector("details")).not.toBeNull();
    expect(rows[2]).toHaveTextContent("Not a valid FIT file");
    expect(screen.getByTestId("summary")).toHaveTextContent(
      /1 imported.*1 already imported.*1 failed/i,
    );
  });

  it("links straight to the run when exactly one was imported", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1" },
    });
    worker.emit({ type: "done", summary: summary() });
    expect(screen.getByRole("link", { name: /view run/i })).toHaveAttribute(
      "href",
      "/activities/act-1",
    );
  });

  it("suggests re-checking all runs when an imported run is older than saved ones", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1", olderThanExisting: true },
    });
    worker.emit({ type: "done", summary: summary() });
    expect(screen.getByTestId("summary")).toHaveTextContent(
      "Some imported runs are older than runs you already had. Re-check all runs in Settings to update comparisons.",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
  });

  it("does not suggest re-checking when every imported run is the newest", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1", olderThanExisting: false },
    });
    worker.emit({ type: "done", summary: summary() });
    expect(screen.getByTestId("summary")).not.toHaveTextContent(/older than runs/);
  });

  it("links to the filtered list when several runs were imported", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1" },
    });
    worker.emit({
      type: "result",
      result: { file: "b.fit", status: "imported", activityId: "act-2" },
    });
    worker.emit({ type: "done", summary: summary({ total: 2, imported: 2 }) });
    expect(screen.getByRole("link", { name: /view imported runs/i })).toHaveAttribute(
      "href",
      "/activities?import=job-7",
    );
  });

  it("reports a cancelled import", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({ type: "done", summary: summary({ total: 4, imported: 4, cancelled: true }) });
    expect(screen.getByTestId("summary")).toHaveTextContent(/cancelled/i);
  });

  it("shows an error message if the import could not start", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({ type: "error", message: "offline" });
    expect(screen.getByRole("alert")).toHaveTextContent(/could not finish.*offline/i);
  });

  it("recovers when the worker crashes instead of staying stuck on running", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    act(() => worker.onerror?.(new Event("error")));
    expect(screen.getByRole("alert")).toHaveTextContent(/stopped unexpectedly/i);
    expect(screen.getByLabelText(/choose files/i)).toBeEnabled();
  });

  it("disables importing while offline and says why", () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    renderClient();
    expect(screen.getByText(/you are offline/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /choose watch folder/i })).toBeDisabled();
    expect(screen.getByLabelText(/choose files/i)).toBeDisabled();
  });

  it("offers the watch's profile values after an import, and applies them only on Use", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    const hints = {
      maxHr: 200,
      restingHr: 60,
      weightKg: 70.1,
      heightCm: 175,
      sex: "male" as const,
    };
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "x", profileHints: hints },
    });
    worker.emit({ type: "done", summary: summary() });
    const card = screen.getByTestId("watch-card");
    expect(card).toHaveTextContent(/maximum heart rate 200/i);
    expect(card).toHaveTextContent(/resting 60/i);
    expect(card).toHaveTextContent(/70\.1 kg/);
    expect(card).toHaveTextContent(/175 cm/);
    expect(applyWatchProfile).not.toHaveBeenCalled();
    await userEvent.click(within(card).getByRole("button", { name: /use these/i }));
    expect(applyWatchProfile).toHaveBeenCalledWith(hints);
    expect(await screen.findByText(/saved to your settings/i)).toBeInTheDocument();
  });

  it("hides the watch card on Not now without saving", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: {
        file: "a.fit",
        status: "imported",
        activityId: "x",
        profileHints: { maxHr: 200, restingHr: null, weightKg: null, heightCm: null, sex: null },
      },
    });
    worker.emit({ type: "done", summary: summary() });
    await userEvent.click(screen.getByRole("button", { name: /not now/i }));
    expect(screen.queryByTestId("watch-card")).not.toBeInTheDocument();
    expect(applyWatchProfile).not.toHaveBeenCalled();
  });

  it("terminates the worker on unmount", async () => {
    const { unmount } = renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    unmount();
    expect(worker.terminated).toBe(true);
  });

  it("blocks importing while offline and allows it again once back online", () => {
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    renderClient();
    expect(screen.getByText(/You are offline/)).toBeInTheDocument();
    expect(screen.getByLabelText(/choose files/i)).toBeDisabled();

    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/choose files/i)).toBeEnabled();
  });
});

describe("Import page motion", () => {
  it("fills the progress bar file by file when the number of files is known", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit("a.fit"), fit("b.fit")]);
    const bar = screen.getByRole("progressbar", { name: "Import progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "0");
    expect(bar).toHaveAttribute("aria-valuemax", "2");
    worker.emit({ type: "progress", processed: 1, current: "a.fit" });
    expect(bar).toHaveAttribute("aria-valuenow", "1");
    const fill = bar.querySelector(".progress-fill") as HTMLElement;
    expect(fill.style.transform).toBe("scaleX(0.5)");
  });

  it("shows a moving bar with no value for a zip, whose file count is unknown", () => {
    renderClient();
    fireEvent.drop(screen.getByTestId("drop-zone"), {
      dataTransfer: { files: [new File(["z"], "export.zip")] },
    });
    const bar = screen.getByRole("progressbar", { name: "Import progress" });
    expect(bar).not.toHaveAttribute("aria-valuenow");
    expect(bar.querySelector(".progress-fill")).toHaveClass("progress-indeterminate");
  });

  it("marks an imported file with a check beside the unchanged word Imported", async () => {
    renderClient();
    await userEvent.upload(screen.getByLabelText(/choose files/i), [fit()]);
    worker.emit({
      type: "result",
      result: { file: "a.fit", status: "imported", activityId: "act-1" },
    });
    const row = within(screen.getByRole("list", { name: /import results/i })).getByRole("listitem");
    expect(row).toHaveTextContent("a.fit Imported");
    expect(row.querySelector("svg[data-result-icon]")).toHaveAttribute("aria-hidden", "true");
  });

  it("marks the drop area while files are dragged over it", () => {
    renderClient();
    const zone = screen.getByTestId("drop-zone");
    expect(zone).not.toHaveAttribute("data-dragging");
    fireEvent.dragOver(zone);
    expect(zone).toHaveAttribute("data-dragging", "true");
    fireEvent.dragLeave(zone);
    expect(zone).not.toHaveAttribute("data-dragging");
  });
});
