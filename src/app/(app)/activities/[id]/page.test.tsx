import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION } from "@/lib/analysis/config";
import { makeRun } from "@/lib/comparison/test-helpers";
import { buildComparisonView, type ComparisonView } from "@/lib/comparison/view";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const getActivityDetail = vi.fn();
vi.mock("@/lib/activities/detail", async (orig) => ({
  ...(await orig<typeof import("@/lib/activities/detail")>()),
  getActivityDetail: (...a: unknown[]) => getActivityDetail(...a),
}));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({}) }));
vi.mock("./delete-action", () => ({ deleteActivity: vi.fn() }));

const loadPrivacyZones = vi.fn();
vi.mock("@/lib/map/privacy-load", () => ({
  loadPrivacyZones: (...a: unknown[]) => loadPrivacyZones(...a),
}));

vi.mock("./route-map", () => ({
  RouteMap: ({
    data,
    hiddenByZones,
  }: {
    data: { collection: { features: unknown[] } } | null;
    hiddenByZones?: boolean;
  }) =>
    data ? (
      <p>Map with {data.collection.features.length} segments</p>
    ) : hiddenByZones ? (
      <p>This route is inside your privacy zones.</p>
    ) : (
      <p>No route recorded</p>
    ),
}));

import ActivityPage from "./page";

const ID = "11111111-1111-4111-8111-111111111111";

const activity = {
  id: ID,
  user_id: "u1",
  name: "Morning run",
  source: "fit",
  sport: "running",
  run_type: "easy",
  started_at: "2026-11-07T16:35:00Z",
  utc_offset_min: 120,
  timezone: "Africa/Johannesburg",
  distance_m: 8430,
  moving_s: 2530,
  elapsed_s: 2600,
  avg_pace_s_per_km: 342,
  avg_hr: 152,
  max_hr: 175,
  avg_cadence_spm: 168,
  ascent_m: 40,
  descent_m: 38,
  calories: 500,
  has_gps: true,
  is_run_walk: false,
  hr_zone_seconds: null,
  verdict: null,
  engine_version: null,
  analysed_at: null,
  not_assessed: null,
  perceived_effort: null,
  notes: null,
};

const detail = (over: Record<string, unknown> = {}) => ({
  activity: { ...activity, ...over },
  comparison: null as ComparisonView | null,
  findings: [],
  laps: [],
  segments: [],
  splits: [],
  stream: null,
  profile: null,
});

const gpsStream = {
  t: [0, 5, 10],
  lat: [-26, -26.0001, -26.0002],
  lng: [28, 28.0001, 28.0002],
  dist: [0, 14, 28],
  alt: [null, null, null],
  hr: [140, 145, 150],
  cad: [null, null, null],
  spd: [2.8, 2.8, 2.8],
};

async function renderPage(id = ID, reveal?: string) {
  render(
    await ActivityPage({
      params: Promise.resolve({ id }),
      searchParams: Promise.resolve(reveal ? { reveal } : {}),
    }),
  );
}

beforeEach(() => {
  loadPrivacyZones.mockReset().mockResolvedValue([]);
});

describe("Activity detail page", () => {
  beforeEach(() => getActivityDetail.mockReset());

  it("shows a not-found state with a link back to Activities", async () => {
    getActivityDetail.mockResolvedValue(null);
    await renderPage("nope");
    expect(screen.getByText("We couldn’t find that run")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Activities" })).toHaveAttribute(
      "href",
      "/activities",
    );
  });

  it("shows the headline stats", async () => {
    getActivityDetail.mockResolvedValue(detail());
    await renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Morning run" })).toBeInTheDocument();
    // Headline values set the unit in its own small span, so match the whole value.
    const value = (text: string) =>
      screen.getByText((_, el) => el?.tagName === "DD" && el.textContent === text);
    expect(value("8.43 km")).toBeInTheDocument();
    expect(value("42:10")).toBeInTheDocument();
    expect(value("5:42 /km")).toBeInTheDocument();
    expect(value("152 bpm")).toBeInTheDocument();
    expect(screen.getByText("168 spm")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      `/activities/${ID}/edit`,
    );
  });

  it("leads with four headline stats and keeps the rest in one aligned card", async () => {
    getActivityDetail.mockResolvedValue(detail());
    await renderPage();
    const headline = within(screen.getByRole("region", { name: "Headline stats" }));
    expect(headline.getAllByRole("term").map((t) => t.textContent)).toEqual([
      "Distance",
      "Moving time",
      "Average pace",
      "Average heart rate",
    ]);
    const more = within(screen.getByRole("region", { name: "More stats" }));
    expect(more.getAllByRole("term").map((t) => t.textContent)).toEqual([
      "Max heart rate",
      "Cadence",
      "Ascent (approximate)",
      "Descent (approximate)",
      "Calories",
    ]);
    expect(more.getByText("500 kcal")).toBeInTheDocument();
  });

  it("keeps zones and every table in the left column beside the coach panel", async () => {
    const split = (i: number) => ({
      split_index: i,
      distance_m: 1000,
      duration_s: 330,
      pace_s_per_km: 330,
      avg_hr: 150,
      avg_cadence_spm: 168,
      elevation_change_m: 0,
    });
    const lap = {
      lap_index: 0,
      start_offset_s: 0,
      duration_s: 330,
      distance_m: 1000,
      avg_hr: 150,
      max_hr: 160,
      avg_cadence_spm: 168,
      ascent_m: 0,
    };
    getActivityDetail.mockResolvedValue({
      ...detail({ hr_zone_seconds: [60, 60, 60, 60, 60] }),
      splits: [split(1), split(2)],
      laps: [lap],
    });
    await renderPage();
    for (const name of [/^Time in heart-rate zones/, /^Splits/, /^Laps/]) {
      expect(screen.getByRole("heading", { name }).closest(".lg\\:col-span-8")).not.toBeNull();
    }
  });

  it("explains a manual run has no map or charts", async () => {
    getActivityDetail.mockResolvedValue(detail({ source: "manual", has_gps: false }));
    await renderPage();
    expect(screen.getByText("Manual run: no map or charts")).toBeInTheDocument();
    expect(screen.queryByText("Splits")).not.toBeInTheDocument();
    // No empty second row, which would add a stray grid gap.
    expect(document.querySelector(".lg\\:row-start-2")).toBeNull();
  });

  it("says No route recorded for a run without GPS", async () => {
    getActivityDetail.mockResolvedValue(detail({ has_gps: false }));
    await renderPage();
    expect(screen.getByText("No route recorded")).toBeInTheDocument();
  });

  it("shows charts but No route recorded for a treadmill run with a stream", async () => {
    const col = [null, null, null];
    getActivityDetail.mockResolvedValue({
      ...detail({ has_gps: false }),
      stream: {
        t: [0, 5, 10],
        lat: col,
        lng: col,
        dist: [0, 14, 28],
        alt: col,
        hr: [140, 145, 150],
        cad: col,
        spd: [2.8, 2.8, 2.8],
      },
    });
    await renderPage();
    expect(screen.getByText("No route recorded")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Charts" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Heart rate chart" })).toBeInTheDocument();
  });

  it("passes the route to the map for a GPS run", async () => {
    getActivityDetail.mockResolvedValue({
      ...detail(),
      stream: {
        t: [0, 5, 10],
        lat: [-26, -26.0001, -26.0002],
        lng: [28, 28.0001, 28.0002],
        dist: [0, 14, 28],
        alt: [null, null, null],
        hr: [140, 145, 150],
        cad: [null, null, null],
        spd: [2.8, 2.8, 2.8],
      },
    });
    await renderPage();
    expect(screen.getByText("Map with 2 segments")).toBeInTheDocument();
  });

  it("shows the run/walk segments table only for run/walk activities", async () => {
    const seg = [
      {
        segment_index: 0,
        kind: "run",
        start_offset_s: 0,
        duration_s: 120,
        distance_m: 400,
        avg_speed_mps: 3.3,
        avg_hr: 160,
        max_hr: 170,
        avg_cadence_spm: 170,
      },
    ];
    getActivityDetail.mockResolvedValue({ ...detail({ is_run_walk: true }), segments: seg });
    await renderPage();
    expect(screen.getByRole("heading", { name: /^Run and walk segments/ })).toBeInTheDocument();
  });

  it("renders a select button for each split", async () => {
    const split = (i: number) => ({
      split_index: i,
      distance_m: 1000,
      duration_s: 330,
      pace_s_per_km: 330,
      avg_hr: 150,
      avg_cadence_spm: 168,
      elevation_change_m: 1,
    });
    getActivityDetail.mockResolvedValue({
      ...detail(),
      splits: [split(1), split(2)],
      stream: gpsStream,
    });
    await renderPage();
    expect(screen.getByRole("button", { name: "Show km 1 on map" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.queryByRole("button", { name: "Show km 2 on map" })).not.toBeInTheDocument();
  });

  it("passes only the kilometres with map data, so a GPS run gets exactly those buttons", async () => {
    const n = 25;
    const idx = Array.from({ length: n }, (_, i) => i);
    const stream = {
      t: idx.map((i) => i * 60),
      lat: idx.map((i) => -26 + i * 0.001),
      lng: idx.map((i) => 28 + i * 0.001),
      dist: idx.map((i) => i * 100),
      alt: idx.map(() => null),
      hr: idx.map(() => 150),
      cad: idx.map(() => null),
      spd: idx.map(() => 2.8),
    };
    const split = (i: number) => ({
      split_index: i,
      distance_m: 1000,
      duration_s: 330,
      pace_s_per_km: 330,
      avg_hr: 150,
      avg_cadence_spm: 168,
      elevation_change_m: 1,
    });
    getActivityDetail.mockResolvedValue({
      ...detail(),
      splits: [split(1), split(2), split(3), split(9)],
      stream,
    });
    await renderPage();
    expect(screen.getByRole("button", { name: "Show km 1 on map" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show km 2 on map" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show km 3 on map" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Show km 9 on map" })).not.toBeInTheDocument();
  });

  it("renders no split buttons for a manual run", async () => {
    const split = {
      split_index: 1,
      distance_m: 1000,
      duration_s: 330,
      pace_s_per_km: 330,
      avg_hr: 150,
      avg_cadence_spm: 168,
      elevation_change_m: 1,
    };
    getActivityDetail.mockResolvedValue({
      ...detail({ source: "manual", has_gps: false }),
      splits: [split],
    });
    await renderPage();
    expect(screen.queryAllByRole("button", { name: /Show km/ })).toHaveLength(0);
  });

  describe("coaching panel", () => {
    const analysed = {
      verdict: "needs_attention",
      engine_version: ENGINE_VERSION,
      analysed_at: "2026-12-07T10:00:00Z",
      not_assessed: [{ area: "effort", reason: "no run type set" }],
    };
    const finding = {
      rule_code: "H2",
      kind: "problem",
      title: "Running stretches were intense",
      explanation: "Your heart rate was high.",
      evidence: { runningHr: 178 },
      suggestion: "Try a slower pace.",
      priority: 10,
    };

    it("shows the stored findings, the verdict and not-assessed line", async () => {
      getActivityDetail.mockResolvedValue({ ...detail(analysed), findings: [finding] });
      await renderPage();
      const panel = within(screen.getByRole("region", { name: "Coaching" }));
      expect(panel.getByText("Needs attention")).toBeInTheDocument();
      expect(panel.getByText("Running stretches were intense")).toBeInTheDocument();
      expect(panel.getByText(/Not assessed: effort/)).toBeInTheDocument();
      expect(panel.queryByRole("button")).not.toBeInTheDocument();
    });

    it("says Not checked yet when the run was never analysed", async () => {
      getActivityDetail.mockResolvedValue(detail());
      await renderPage();
      expect(screen.getByText("Not checked yet")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Check this run" })).toBeInTheDocument();
    });

    it("offers Check again when the engine version is out of date", async () => {
      getActivityDetail.mockResolvedValue({
        ...detail({ ...analysed, engine_version: "old" }),
        findings: [finding],
      });
      await renderPage();
      expect(screen.getByRole("button", { name: "Check again" })).toBeInTheDocument();
      expect(screen.getByText("Running stretches were intense")).toBeInTheDocument();
    });

    it("shows the panel for a manual run too", async () => {
      getActivityDetail.mockResolvedValue(
        detail({ ...analysed, source: "manual", has_gps: false }),
      );
      await renderPage();
      expect(screen.getByRole("region", { name: "Coaching" })).toBeInTheDocument();
    });

    it("puts the panel between the map and the charts, in a 8/4 grid from lg", async () => {
      getActivityDetail.mockResolvedValue({
        ...detail(analysed),
        stream: gpsStream,
      });
      await renderPage();
      const map = screen.getByText(/Map with/);
      const panel = screen.getByRole("region", { name: "Coaching" });
      const charts = screen.getByRole("heading", { name: "Charts" });
      const follows = (a: Node, b: Node) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(follows(map, panel)).toBe(true);
      expect(follows(panel, charts)).toBe(true);
      expect(panel.parentElement).toHaveClass("lg:col-span-4", "lg:sticky");
      expect(panel.parentElement?.parentElement).toHaveClass("lg:grid-cols-12");
      expect(map.closest(".lg\\:col-span-8")).not.toBeNull();
      expect(charts.closest(".lg\\:col-span-8")).not.toBeNull();
    });
  });

  describe("comparison panel", () => {
    const view = buildComparisonView(
      makeRun({ id: ID }),
      { similar: [], earlierBests: {}, hasEarlierRun: true },
      {},
    );

    it("comes after the coaching panel and before the charts, in the left column", async () => {
      getActivityDetail.mockResolvedValue({ ...detail(), stream: gpsStream, comparison: view });
      await renderPage();
      const coaching = screen.getByRole("region", { name: "Coaching" });
      const panel = screen.getByRole("region", { name: "Compared with earlier runs" });
      const charts = screen.getByRole("heading", { name: "Charts" });
      const follows = (a: Node, b: Node) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      expect(follows(coaching, panel)).toBe(true);
      expect(follows(panel, charts)).toBe(true);
      expect(panel.closest(".lg\\:col-span-8")).not.toBeNull();
    });

    it("shows for a manual run without charts", async () => {
      getActivityDetail.mockResolvedValue({
        ...detail({ source: "manual", has_gps: false }),
        comparison: view,
      });
      await renderPage();
      expect(
        screen.getByRole("region", { name: "Compared with earlier runs" }),
      ).toBeInTheDocument();
    });

    it("offers a link to compare this run with another", async () => {
      getActivityDetail.mockResolvedValue({ ...detail(), comparison: view });
      await renderPage();
      expect(screen.getByRole("link", { name: "Compare with another run" })).toHaveAttribute(
        "href",
        `/compare?a=${ID}`,
      );
    });
  });

  it("omits the segments table for ordinary runs", async () => {
    getActivityDetail.mockResolvedValue(detail());
    await renderPage();
    expect(
      screen.queryByRole("heading", { name: /^Run and walk segments/ }),
    ).not.toBeInTheDocument();
  });
});

describe("Activity detail page with privacy zones", () => {
  // 41 samples heading north from -26 in 55 m steps; the middle one has a latitude found nowhere else.
  const MARK = "-26.0101234";
  const n = 41;
  const lat = Array.from({ length: n }, (_, i) => (i === 20 ? Number(MARK) : -26 + i * -0.0005));
  const longStream = {
    t: lat.map((_, i) => i * 20),
    lat,
    lng: lat.map(() => 28),
    dist: lat.map((_, i) => i * 55.6),
    alt: lat.map(() => null),
    hr: lat.map(() => 150),
    cad: lat.map(() => null),
    spd: lat.map(() => 2.8),
  };
  const zone = { id: "z1", label: "Home", lat: -26.01, lng: 28, radiusM: 300 };

  /** Every prop in the element tree, without rendering, as one string. */
  function allProps(node: unknown, seen = new Set<unknown>()): string {
    if (!node || typeof node !== "object" || seen.has(node)) return "";
    seen.add(node);
    if (Array.isArray(node)) return node.map((c) => allProps(c, seen)).join("");
    const el = node as { props?: Record<string, unknown> };
    if (!el.props) return "";
    const { children, ...rest } = el.props;
    return (
      JSON.stringify(rest, (_k, v) => (typeof v === "function" ? undefined : v)) +
      allProps(children, seen)
    );
  }

  it("hides by default and offers Show full route", async () => {
    loadPrivacyZones.mockResolvedValue([zone]);
    getActivityDetail.mockResolvedValue({ ...detail(), stream: longStream });
    await renderPage();
    expect(loadPrivacyZones).toHaveBeenCalledWith(expect.anything(), "u1");
    expect(screen.getByRole("link", { name: "Show full route" })).toHaveAttribute(
      "href",
      `/activities/${ID}?reveal=1`,
    );
    expect(screen.getByText("Parts inside your privacy zones are hidden.")).toBeInTheDocument();
  });

  it("sends no coordinate inside a zone to any prop", async () => {
    loadPrivacyZones.mockResolvedValue([zone]);
    getActivityDetail.mockResolvedValue({ ...detail(), stream: longStream });
    const tree = await ActivityPage({
      params: Promise.resolve({ id: ID }),
      searchParams: Promise.resolve({}),
    });
    expect(allProps(tree)).not.toContain(MARK.slice(1));
    // The same check finds the point when the route is revealed, so it really looks.
    const full = await ActivityPage({
      params: Promise.resolve({ id: ID }),
      searchParams: Promise.resolve({ reveal: "1" }),
    });
    expect(allProps(full)).toContain(MARK.slice(1));
  });

  it("reveal=1 shows the full route and offers Hide private areas", async () => {
    loadPrivacyZones.mockResolvedValue([zone]);
    getActivityDetail.mockResolvedValue({ ...detail(), stream: longStream });
    await renderPage(ID, "1");
    expect(screen.getByRole("link", { name: "Hide private areas" })).toHaveAttribute(
      "href",
      `/activities/${ID}`,
    );
    expect(screen.getByText("Showing the full route.")).toBeInTheDocument();
  });

  it("has no toggle without zones", async () => {
    getActivityDetail.mockResolvedValue({ ...detail(), stream: longStream });
    await renderPage();
    expect(screen.queryByRole("link", { name: "Show full route" })).toBeNull();
    expect(screen.getByText(/^Map with \d+ segments$/)).toBeInTheDocument();
  });

  it("says the route is inside your zones when nothing is visible", async () => {
    loadPrivacyZones.mockResolvedValue([
      { ...zone, radiusM: 1000 },
      { ...zone, id: "z2", lat: -26, radiusM: 1000 },
      { ...zone, id: "z3", lat: -26.02, radiusM: 1000 },
    ]);
    getActivityDetail.mockResolvedValue({ ...detail(), stream: longStream });
    await renderPage();
    expect(screen.getByText("This route is inside your privacy zones.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show full route" })).toBeInTheDocument();
  });

  it("still says No route recorded for a run without GPS when zones exist", async () => {
    loadPrivacyZones.mockResolvedValue([zone]);
    getActivityDetail.mockResolvedValue(detail({ has_gps: false }));
    await renderPage();
    expect(screen.getByText("No route recorded")).toBeInTheDocument();
  });
});
