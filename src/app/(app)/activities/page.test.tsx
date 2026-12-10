import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const listActivities = vi.fn();
vi.mock("@/lib/activities/list", async (orig) => ({
  ...(await orig<typeof import("@/lib/activities/list")>()),
  listActivities: (...a: unknown[]) => listActivities(...a),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
  }),
}));
const loadPrivacyZones = vi.fn();
vi.mock("@/lib/map/privacy-load", () => ({
  loadPrivacyZones: (...a: unknown[]) => loadPrivacyZones(...a),
}));

import ActivitiesPage from "./page";

const row = (i: number) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`,
  name: `Run ${i}`,
  started_at: "2026-11-07T16:35:00Z",
  utc_offset_min: 120,
  run_type: "easy",
  distance_m: 5000,
  moving_s: 1500,
  avg_pace_s_per_km: 300,
  avg_hr: 150,
  verdict: null,
  route_geojson: null,
  source: "fit",
  has_gps: false,
});

async function renderPage(params: Record<string, string> = {}) {
  render(await ActivitiesPage({ searchParams: Promise.resolve(params) }));
}

describe("Activities page", () => {
  beforeEach(() => {
    listActivities.mockReset();
    loadPrivacyZones.mockReset().mockResolvedValue([]);
  });

  it("shows the empty state with an Import link when nothing has been imported", async () => {
    listActivities.mockResolvedValue({ rows: [], hasMore: false, error: null });
    await renderPage();
    expect(screen.getByText(/No runs yet/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Import/ })[0]).toHaveAttribute("href", "/import");
  });

  it("offers to clear filters when a filtered search is empty", async () => {
    listActivities.mockResolvedValue({ rows: [], hasMore: false, error: null });
    await renderPage({ q: "zzz" });
    expect(screen.getByText("No runs match these filters")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Clear filters" }).length).toBeGreaterThan(0);
  });

  it("links Load more with a larger limit and keeps the filters", async () => {
    listActivities.mockResolvedValue({ rows: [row(1)], hasMore: true, error: null });
    await renderPage({ runType: "easy" });
    const more = screen.getByRole("link", { name: "Load more" });
    expect(more.getAttribute("href")).toContain("limit=60");
    expect(more.getAttribute("href")).toContain("runType=easy");
  });

  it("shows an error state with a retry link", async () => {
    listActivities.mockResolvedValue({ rows: [], hasMore: false, error: "boom" });
    await renderPage();
    expect(screen.getByText(/couldn.t load your runs/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toBeInTheDocument();
  });

  it("does not render a Load more link on the last page", async () => {
    listActivities.mockResolvedValue({ rows: [row(1)], hasMore: false, error: null });
    await renderPage();
    expect(screen.queryByRole("link", { name: "Load more" })).not.toBeInTheDocument();
  });

  const crossing = {
    type: "LineString",
    coordinates: [
      [-0.01, 0],
      [0.01, 0],
    ],
  };

  it("clips thumbnails with the owner's zones", async () => {
    loadPrivacyZones.mockResolvedValue([{ id: "z", label: "Home", lat: 0, lng: 0, radiusM: 300 }]);
    listActivities.mockResolvedValue({
      rows: [{ ...row(1), route_geojson: crossing, has_gps: true }],
      hasMore: false,
      error: null,
    });
    const { container } = render(await ActivitiesPage({ searchParams: Promise.resolve({}) }));
    expect(loadPrivacyZones).toHaveBeenCalledWith(expect.anything(), "u1");
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });

  it("draws the whole route when there are no zones", async () => {
    listActivities.mockResolvedValue({
      rows: [{ ...row(1), route_geojson: crossing, has_gps: true }],
      hasMore: false,
      error: null,
    });
    const { container } = render(await ActivitiesPage({ searchParams: Promise.resolve({}) }));
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
  });
});
