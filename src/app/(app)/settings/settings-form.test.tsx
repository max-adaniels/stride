import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Tables } from "@/lib/supabase/database.types";

const saveProfile = vi.fn();
vi.mock("./actions", () => ({ saveProfile: (...a: unknown[]) => saveProfile(...a) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// Like next-themes, setTheme is a new function after every change of theme.
const themeCalls = vi.hoisted(() => [] as string[]);
// The theme this device shows, as next-themes reports it (the quick switch changes it).
const device = vi.hoisted(() => ({ theme: undefined as string | undefined }));
vi.mock("next-themes", () => ({
  useTheme: () => ({
    theme: device.theme,
    resolvedTheme: "light",
    setTheme: (t: string) => {
      themeCalls.push(t);
    },
  }),
}));

import { SettingsForm } from "./settings-form";

const NOW = new Date("2026-06-01");
const profile = (over: Partial<Tables<"profiles">> = {}): Tables<"profiles"> => ({
  user_id: "u1",
  display_name: null,
  birth_year: 1990,
  max_hr: null,
  resting_hr: null,
  units: "metric",
  timezone: "Africa/Johannesburg",
  height_cm: null,
  sex: null,
  hr_zone_method: "watch",
  hr_zone_bounds: null,
  hr_source: "estimated",
  ai_summary_enabled: false,
  theme: "system",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  ...over,
});
const zoneRows = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => r.textContent ?? "");

describe("SettingsForm", () => {
  it("estimates max heart rate from birth year and labels it estimated", () => {
    render(<SettingsForm profile={profile()} now={NOW} />);
    expect(screen.getByText("183 bpm")).toBeInTheDocument();
    expect(screen.getByText(/estimated from birth year/i)).toBeInTheDocument();
    expect(zoneRows()[0]).toContain("92-109 bpm");
  });

  it("uses an entered max heart rate and drops the estimated label", async () => {
    render(<SettingsForm profile={profile()} now={NOW} />);
    await userEvent.type(screen.getByLabelText("Maximum heart rate"), "190");
    expect(screen.queryByText(/estimated from birth year/i)).not.toBeInTheDocument();
    expect(zoneRows()[0]).toContain("95-113 bpm");
  });

  it("computes heart-rate reserve zones from max and resting", async () => {
    render(<SettingsForm profile={profile({ max_hr: 190, resting_hr: 50 })} now={NOW} />);
    await userEvent.selectOptions(screen.getByLabelText("Zone method"), "reserve");
    expect(zoneRows()[0]).toContain("120-133 bpm");
  });

  it("asks for resting heart rate instead of showing reserve zones without it", async () => {
    render(<SettingsForm profile={profile({ max_hr: 190 })} now={NOW} />);
    await userEvent.selectOptions(screen.getByLabelText("Zone method"), "reserve");
    expect(
      screen.getByText("Enter resting heart rate to use heart-rate reserve"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("asks for birth year or max heart rate when both are blank", () => {
    render(<SettingsForm profile={profile({ birth_year: null })} now={NOW} />);
    expect(
      screen.getByText("Enter your birth year or maximum heart rate to see your zones."),
    ).toBeInTheDocument();
  });

  it("does not preview zones from a half-typed birth year", async () => {
    render(<SettingsForm profile={profile({ birth_year: null })} now={NOW} />);
    await userEvent.type(screen.getByLabelText("Birth year"), "19");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByText(/-\d+ bpm/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Enter your birth year or maximum heart rate to see your zones."),
    ).toBeInTheDocument();
  });

  it("does not preview zones from an out-of-range max heart rate", async () => {
    render(<SettingsForm profile={profile({ birth_year: null })} now={NOW} />);
    await userEvent.type(screen.getByLabelText("Maximum heart rate"), "5");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("falls back to defaults when the profile row is missing", () => {
    render(<SettingsForm profile={null} now={NOW} />);
    expect(screen.getByLabelText("Time zone")).toHaveValue("Africa/Johannesburg");
    expect(screen.getByLabelText("Zone method")).toHaveValue("watch");
  });

  it("starts a re-check by itself after heart-rate settings were saved", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ processed: 2, failed: 0, nextAfterId: null })),
      );
    vi.stubGlobal("fetch", fetchMock);
    saveProfile.mockResolvedValue({ status: "saved", recheck: true });
    render(<SettingsForm profile={profile()} now={NOW} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Done\. 2 runs checked\./)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("starts a re-check again on a second qualifying save", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ processed: 2, failed: 0, nextAfterId: null })),
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    saveProfile
      .mockResolvedValueOnce({ status: "saved", recheck: true, savedAt: 1 })
      .mockResolvedValueOnce({ status: "saved", recheck: true, savedAt: 2 });
    render(<SettingsForm profile={profile()} now={NOW} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(/Done\. 2 runs checked\./);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("does not start a re-check when nothing heart-rate related changed", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    saveProfile.mockResolvedValue({ status: "saved", recheck: false });
    render(<SettingsForm profile={profile()} now={NOW} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows exactly one re-check button, before and after a heart-rate save", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ processed: 2, failed: 0, nextAfterId: null })),
        ),
    );
    saveProfile.mockResolvedValue({ status: "saved", recheck: true, savedAt: 1 });
    render(
      <SettingsForm profile={profile()} now={NOW}>
        <p>Run checks section</p>
      </SettingsForm>,
    );
    expect(screen.getByText("Run checks section")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Re-check all runs" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(/Done\. 2 runs checked\./);
    expect(screen.getAllByRole("button", { name: "Re-check all runs" })).toHaveLength(1);
  });

  it("has Save as its only submit button", () => {
    render(<SettingsForm profile={profile()} now={NOW} />);
    const submits = screen
      .getAllByRole("button")
      .filter((b) => (b as HTMLButtonElement).type === "submit");
    expect(submits.map((b) => b.textContent)).toEqual(["Save"]);
  });
});

describe("SettingsForm errors", () => {
  it("shows the action's own message, such as the rate limit", async () => {
    saveProfile.mockResolvedValue({
      status: "error",
      formError: "Too many attempts. Try again in a few minutes.",
    });
    render(<SettingsForm profile={profile()} now={NOW} />);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in a few minutes.",
    );
  });

  it("keeps a theme chosen on the cards instead of snapping back to the saved one", async () => {
    themeCalls.length = 0;
    render(<SettingsForm profile={profile({ theme: "trail" })} now={NOW} />);
    expect(themeCalls).toEqual(["trail"]);
    await userEvent.click(screen.getByRole("radio", { name: "Race day" }));
    await userEvent.type(screen.getByLabelText("Display name"), "Sam");
    expect(themeCalls.at(-1)).toBe("race");
    expect(themeCalls.filter((t) => t === "trail")).toHaveLength(1);
  });

  it("saves the theme chosen on the picker cards", async () => {
    saveProfile.mockReset().mockResolvedValue({ status: "saved", recheck: false });
    render(<SettingsForm profile={profile({ theme: "dark" })} now={NOW} />);
    expect(screen.getByRole("radio", { name: "Calm" })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Race day" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalled());
    const data = saveProfile.mock.calls[0][1] as FormData;
    expect(data.get("theme")).toBe("race");
  });

  it("follows the quick switch, so saving other fields does not write the old theme back", async () => {
    saveProfile.mockReset().mockResolvedValue({ status: "saved", recheck: false });
    device.theme = "trail";
    const { rerender } = render(<SettingsForm profile={profile({ theme: "trail" })} now={NOW} />);
    device.theme = "night"; // chosen from the sidebar while Settings is open
    rerender(<SettingsForm profile={profile({ theme: "trail" })} now={NOW} />);
    expect(screen.getByRole("radio", { name: "Night run" })).toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saveProfile).toHaveBeenCalled());
    expect((saveProfile.mock.calls[0][1] as FormData).get("theme")).toBe("night");
    device.theme = undefined;
  });
});
