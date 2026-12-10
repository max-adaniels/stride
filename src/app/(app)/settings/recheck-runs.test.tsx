import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { RecheckRuns } from "./recheck-runs";

const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("RecheckRuns", () => {
  it("calls the route until nextAfterId is null and reports the total", async () => {
    fetchMock
      .mockImplementationOnce(() => json({ processed: 20, failed: 0, nextAfterId: "a" }))
      .mockImplementationOnce(() => json({ processed: 20, failed: 0, nextAfterId: "b" }))
      .mockImplementationOnce(() => json({ processed: 5, failed: 0, nextAfterId: null }));
    render(<RecheckRuns totalRuns={45} />);
    await userEvent.click(screen.getByRole("button", { name: "Re-check all runs" }));
    expect(await screen.findByText("Done. 45 runs checked.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/analysis/recheck");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ afterId: null });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ afterId: "a" });
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ afterId: "b" });
    expect(refresh).toHaveBeenCalled();
  });

  it("shows progress in a polite live region and disables the button while running", async () => {
    let release: (r: Response) => void = () => {};
    fetchMock
      .mockImplementationOnce(() => json({ processed: 20, failed: 0, nextAfterId: "a" }))
      .mockImplementationOnce(() => json({ processed: 20, failed: 0, nextAfterId: "b" }))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((res) => {
            release = res;
          }),
      );
    render(<RecheckRuns totalRuns={45} />);
    await userEvent.click(screen.getByRole("button", { name: "Re-check all runs" }));
    const progress = await screen.findByText("Checked 40 of 45");
    expect(progress.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("button", { name: "Re-check all runs" })).toBeDisabled();
    release(new Response(JSON.stringify({ processed: 5, failed: 0, nextAfterId: null })));
    await screen.findByText("Done. 45 runs checked.");
    expect(screen.getByRole("button", { name: "Re-check all runs" })).toBeEnabled();
  });

  it("reports runs that could not be checked", async () => {
    fetchMock
      .mockImplementationOnce(() => json({ processed: 20, failed: 1, nextAfterId: "a" }))
      .mockImplementationOnce(() => json({ processed: 25, failed: 0, nextAfterId: null }));
    render(<RecheckRuns totalRuns={45} />);
    await userEvent.click(screen.getByRole("button", { name: "Re-check all runs" }));
    expect(
      await screen.findByText("Done. 44 runs checked, 1 could not be checked."),
    ).toBeInTheDocument();
  });

  it("stops and says so on a non-OK response", async () => {
    fetchMock.mockImplementationOnce(() => json({ error: "x" }, 500));
    render(<RecheckRuns totalRuns={45} />);
    await userEvent.click(screen.getByRole("button", { name: "Re-check all runs" }));
    expect(await screen.findByText("Could not finish re-checking. Try again.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Re-check all runs" })).toBeEnabled();
  });

  it("stops when the request itself fails", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    render(<RecheckRuns totalRuns={45} />);
    await userEvent.click(screen.getByRole("button", { name: "Re-check all runs" }));
    expect(await screen.findByText("Could not finish re-checking. Try again.")).toBeInTheDocument();
  });

  it("starts by itself with autoStart", async () => {
    fetchMock.mockImplementationOnce(() => json({ processed: 1, failed: 0, nextAfterId: null }));
    render(<RecheckRuns totalRuns={1} autoStart />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Done. 1 run checked.")).toBeInTheDocument();
  });
});
