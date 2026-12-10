import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { CheckRunButton } from "./check-run-button";

const ID = "11111111-1111-4111-8111-111111111111";
const fetchMock = vi.fn();

beforeEach(() => {
  refresh.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

describe("CheckRunButton", () => {
  it("posts to the analyse route, shows Checking… and refreshes the page", async () => {
    let release: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((res) => {
          release = res;
        }),
    );
    render(<CheckRunButton activityId={ID} label="Check this run" />);
    await userEvent.click(screen.getByRole("button", { name: "Check this run" }));
    expect(fetchMock).toHaveBeenCalledWith(`/api/activities/${ID}/analyse`, { method: "POST" });
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
    expect(refresh).not.toHaveBeenCalled();
    release(new Response(JSON.stringify({ verdict: "solid" })));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Check this run" })).toBeEnabled();
  });

  it("uses the label it is given", () => {
    render(<CheckRunButton activityId={ID} label="Check again" />);
    expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
  });

  it("shows an inline error on a failed response and does not refresh", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    render(<CheckRunButton activityId={ID} label="Check this run" />);
    await userEvent.click(screen.getByRole("button", { name: "Check this run" }));
    const error = await screen.findByText("Could not check this run. Try again.");
    expect(error.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Check this run" })).toBeEnabled();
  });

  it("shows the error when the request itself fails", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    render(<CheckRunButton activityId={ID} label="Check this run" />);
    await userEvent.click(screen.getByRole("button", { name: "Check this run" }));
    expect(await screen.findByText("Could not check this run. Try again.")).toBeInTheDocument();
  });
});
