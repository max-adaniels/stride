import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const countStale = vi.fn();
const getUser = vi.fn();
let runCount = 0;
const supabase = {
  auth: { getUser },
  from: (table: string) => {
    if (table === "profiles") {
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null }) };
      return q;
    }
    const q = { select: () => q, eq: () => Promise.resolve({ count: runCount, error: null }) };
    return q;
  },
};
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => supabase }));
vi.mock("@/lib/analysis/recheck", () => ({
  countStale: (...a: unknown[]) => countStale(...a),
}));
vi.mock("./settings-form", () => ({
  SettingsForm: ({ children, totalRuns }: { children?: React.ReactNode; totalRuns?: number }) => (
    <div>
      form ({totalRuns}){children}
    </div>
  ),
}));
vi.mock("./your-data", () => ({
  YourData: ({ today }: { today: string }) => <p>your data {today}</p>,
}));
const loadPrivacyZones = vi.fn();
const loadLatestRunStart = vi.fn();
vi.mock("@/lib/map/privacy-load", () => ({
  loadPrivacyZones: (...a: unknown[]) => loadPrivacyZones(...a),
  loadLatestRunStart: (...a: unknown[]) => loadLatestRunStart(...a),
}));
vi.mock("./privacy-zones", () => ({
  PrivacyZones: ({ zones, center }: { zones: unknown[]; center: unknown }) => (
    <p>
      zones {zones.length} centre {JSON.stringify(center)}
    </p>
  ),
}));
vi.mock("./recheck-runs", () => ({
  RecheckRuns: () => <button type="button">Re-check all runs</button>,
}));

import SettingsPage from "./page";

beforeEach(() => {
  getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  countStale.mockReset().mockResolvedValue(3);
  runCount = 45;
  loadPrivacyZones.mockReset().mockResolvedValue([]);
  loadLatestRunStart.mockReset().mockResolvedValue(null);
});

describe("SettingsPage your data", () => {
  it("shows the Your data section with today's date", async () => {
    render(await SettingsPage());
    expect(screen.getByRole("heading", { name: "Your data" })).toBeInTheDocument();
    expect(screen.getByText(/^your data \d{4}-\d{2}-\d{2}$/)).toBeInTheDocument();
  });
});

describe("SettingsPage re-check", () => {
  it("shows how many runs are stale and the re-check button", async () => {
    render(await SettingsPage());
    expect(
      screen.getByText("3 runs were checked with older rules or settings"),
    ).toBeInTheDocument();
    expect(screen.getByText(/form \(45\)/)).toBeInTheDocument();
    expect(countStale).toHaveBeenCalledWith(supabase, "user-1");
  });

  it("leaves the only re-check button to the form", async () => {
    render(await SettingsPage());
    expect(screen.queryByRole("button", { name: /Re-check all runs/ })).not.toBeInTheDocument();
  });

  it("uses the singular for one run", async () => {
    countStale.mockResolvedValue(1);
    render(await SettingsPage());
    expect(screen.getByText("1 run was checked with older rules or settings")).toBeInTheDocument();
  });

  it("still renders the form when the stale count fails", async () => {
    countStale.mockRejectedValue(new Error("boom"));
    render(await SettingsPage());
    expect(screen.getByText("Could not check run status")).toBeInTheDocument();
    expect(screen.getByText(/form \(45\)/)).toBeInTheDocument();
  });

  it("says everything is up to date", async () => {
    countStale.mockResolvedValue(0);
    render(await SettingsPage());
    expect(screen.getByText("All runs are up to date")).toBeInTheDocument();
  });
});

describe("SettingsPage privacy zones", () => {
  const zone = { id: "z", label: "Home", lat: -26.1, lng: 28.05, radiusM: 300 };

  it("shows the Privacy zones section above Your data, centred on the first zone", async () => {
    loadPrivacyZones.mockResolvedValue([zone]);
    loadLatestRunStart.mockResolvedValue([-30, 20]);
    render(await SettingsPage());
    const heading = screen.getByRole("heading", { name: "Privacy zones" });
    expect(loadPrivacyZones).toHaveBeenCalledWith(supabase, "user-1");
    expect(screen.getByText("zones 1 centre [-26.1,28.05]")).toBeInTheDocument();
    const yourData = screen.getByRole("heading", { name: "Your data" });
    expect(
      heading.compareDocumentPosition(yourData) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("centres on the latest run start without zones, else nowhere", async () => {
    loadLatestRunStart.mockResolvedValue([-30, 20]);
    const { unmount } = render(await SettingsPage());
    expect(screen.getByText("zones 0 centre [-30,20]")).toBeInTheDocument();
    unmount();
    loadLatestRunStart.mockResolvedValue(null);
    render(await SettingsPage());
    expect(screen.getByText("zones 0 centre null")).toBeInTheDocument();
  });
});
