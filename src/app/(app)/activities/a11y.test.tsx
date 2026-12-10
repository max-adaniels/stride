import { render } from "@testing-library/react";
import { axe } from "vitest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ENGINE_VERSION } from "@/lib/analysis/config";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const listActivities = vi.fn();
const getActivityDetail = vi.fn();
vi.mock("@/lib/activities/list", async (orig) => ({
  ...(await orig<typeof import("@/lib/activities/list")>()),
  listActivities: (...a: unknown[]) => listActivities(...a),
}));
vi.mock("@/lib/activities/detail", async (orig) => ({
  ...(await orig<typeof import("@/lib/activities/detail")>()),
  getActivityDetail: async (...a: unknown[]) => {
    const d = await getActivityDetail(...a);
    return d && { findings: [], ...d };
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
  }),
}));
vi.mock("./[id]/delete-action", () => ({ deleteActivity: vi.fn() }));
vi.mock("@/lib/map/privacy-load", () => ({ loadPrivacyZones: async () => [] }));
vi.mock("./[id]/route-map", () => ({
  RouteMap: ({ data }: { data: unknown }) =>
    data ? <section aria-label="Route map" /> : <p>No route recorded</p>,
}));

import ActivitiesPage from "./page";
import ActivityPage from "./[id]/page";
import { EditForm } from "./[id]/edit/edit-form";

vi.mock("./[id]/edit/actions", () => ({ saveActivityEdit: vi.fn() }));

const ID = "11111111-1111-4111-8111-111111111111";

const row = (i: number, over: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000000${i}`,
  name: `Run ${i}`,
  started_at: "2026-11-07T16:35:00Z",
  utc_offset_min: 120,
  run_type: "easy",
  distance_m: 5000,
  moving_s: 1500,
  avg_pace_s_per_km: 300,
  avg_hr: 150,
  verdict: "solid",
  route_geojson: {
    type: "LineString",
    coordinates: [
      [28, -26],
      [28.01, -26.01],
    ],
  },
  source: "fit",
  has_gps: true,
  ...over,
});

const activity = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: "Morning run",
  source: "fit",
  run_type: "easy",
  started_at: "2026-11-07T16:35:00Z",
  utc_offset_min: 120,
  timezone: "Africa/Johannesburg",
  distance_m: 8430,
  moving_s: 2530,
  avg_pace_s_per_km: 342,
  avg_hr: 152,
  max_hr: 175,
  avg_cadence_spm: 168,
  ascent_m: 40,
  descent_m: 38,
  calories: 500,
  has_gps: true,
  is_run_walk: false,
  hr_zone_seconds: [60, 300, 900, 600, 100],
  verdict: "strong",
  ...over,
});

const split = (i: number, pace: number) => ({
  split_index: i,
  distance_m: 1000,
  duration_s: pace,
  pace_s_per_km: pace,
  avg_hr: 150,
  avg_cadence_spm: 168,
  elevation_change_m: 2,
});

const stream = {
  t: [0, 5, 10],
  lat: [-26, -26.0001, -26.0002],
  lng: [28, 28.0001, 28.0002],
  dist: [0, 14, 28],
  alt: [1500, 1501, 1502],
  hr: [140, 145, 150],
  cad: [80, 80, 80],
  spd: [2.8, 2.8, 2.8],
};

async function expectNoViolations(ui: React.ReactElement) {
  const { container } = render(ui);
  expect(await axe(container)).toHaveNoViolations();
}

const base = {
  laps: [],
  segments: [],
  splits: [],
  stream,
  profile: null,
};

describe("accessibility", () => {
  beforeEach(() => {
    listActivities.mockReset();
    getActivityDetail.mockReset();
  });

  it("list page with rows", async () => {
    listActivities.mockResolvedValue({
      rows: [row(1), row(2, { verdict: null, source: "manual", route_geojson: null })],
      hasMore: true,
      error: null,
    });
    await expectNoViolations(await ActivitiesPage({ searchParams: Promise.resolve({}) }));
  });

  it("list page empty and filtered-empty", async () => {
    listActivities.mockResolvedValue({ rows: [], hasMore: false, error: null });
    await expectNoViolations(await ActivitiesPage({ searchParams: Promise.resolve({}) }));
    await expectNoViolations(await ActivitiesPage({ searchParams: Promise.resolve({ q: "x" }) }));
  });

  it("detail page for a run/walk activity", async () => {
    getActivityDetail.mockResolvedValue({
      activity: activity({ is_run_walk: true }),
      laps: [
        {
          lap_index: 0,
          start_offset_s: 0,
          duration_s: 330,
          distance_m: 1000,
          avg_hr: 150,
          max_hr: 160,
          avg_cadence_spm: 168,
          ascent_m: 3,
        },
      ],
      segments: [
        {
          segment_index: 0,
          kind: "run",
          start_offset_s: 0,
          duration_s: 6,
          distance_m: 17,
          avg_speed_mps: 2.8,
          avg_hr: 150,
          max_hr: 160,
          avg_cadence_spm: 170,
        },
        {
          segment_index: 1,
          kind: "walk",
          start_offset_s: 6,
          duration_s: 4,
          distance_m: 5,
          avg_speed_mps: 1.3,
          avg_hr: 140,
          max_hr: 150,
          avg_cadence_spm: 110,
        },
      ],
      splits: [split(1, 330), split(2, 300), split(3, 360)],
      stream,
      profile: {
        max_hr: 200,
        birth_year: null,
        resting_hr: 60,
        hr_zone_method: "watch",
        hr_zone_bounds: null,
      },
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  const f = (rule_code: string, kind: string, priority: number) => ({
    rule_code,
    kind,
    title: `Title ${rule_code}`,
    explanation: "Explanation text.",
    evidence: { runningHr: 178, openingPace: 300, driftPercent: 6.5, cadenceSpm: 170 },
    suggestion: kind === "problem" ? "Try a slower pace." : null,
    priority,
  });

  it("detail page with findings in every group", async () => {
    getActivityDetail.mockResolvedValue({
      ...base,
      activity: activity({
        verdict: "needs_attention",
        engine_version: ENGINE_VERSION,
        analysed_at: "2026-12-07T10:00:00Z",
        not_assessed: [{ area: "effort", reason: "no run type set" }],
      }),
      findings: [
        f("H2", "problem", 1),
        f("P2", "watch", 2),
        f("C1", "strength", 3),
        f("R1", "ok", 4),
        f("D1", "info", 5),
      ],
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  it("detail page for a run that has not been checked yet", async () => {
    getActivityDetail.mockResolvedValue({
      ...base,
      activity: activity({ verdict: null, analysed_at: null }),
      findings: [],
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  it("detail page for a stale check", async () => {
    getActivityDetail.mockResolvedValue({
      ...base,
      activity: activity({ engine_version: "old", analysed_at: "2026-12-07T10:00:00Z" }),
      findings: [f("C1", "strength", 3)],
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  it("detail page for a treadmill run", async () => {
    getActivityDetail.mockResolvedValue({
      activity: activity({ has_gps: false }),
      laps: [],
      segments: [],
      splits: [split(1, 330), split(2, 340)],
      stream: { ...stream, lat: [null, null, null], lng: [null, null, null] },
      profile: null,
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  it("detail page for a manual run", async () => {
    getActivityDetail.mockResolvedValue({
      activity: activity({
        source: "manual",
        has_gps: false,
        hr_zone_seconds: null,
        verdict: null,
      }),
      laps: [],
      segments: [],
      splits: [],
      stream: null,
      profile: null,
    });
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: ID }) }));
  });

  it("detail page when the run is not found", async () => {
    getActivityDetail.mockResolvedValue(null);
    await expectNoViolations(await ActivityPage({ params: Promise.resolve({ id: "nope" }) }));
  });

  it("edit form", async () => {
    await expectNoViolations(
      <EditForm
        activity={{
          id: ID,
          name: "Run",
          run_type: "easy",
          perceived_effort: 5,
          notes: "",
          source: "fit",
        }}
      />,
    );
  });
});
