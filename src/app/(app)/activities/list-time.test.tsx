import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { LIST_COLUMNS } from "@/lib/activities/list";
import { ActivityRow } from "./activity-row";

it("selects the stored time zone so the list agrees with the detail page", () => {
  expect(LIST_COLUMNS).toContain("timezone");
});

it("uses the run's stored time zone when the offset is missing", () => {
  render(
    <ActivityRow
      pieces={[]}
      row={{
        id: "11111111-1111-4111-8111-111111111111",
        name: "Abroad",
        started_at: "2026-11-07T16:35:00Z",
        utc_offset_min: null,
        timezone: "UTC",
        run_type: null,
        distance_m: 5000,
        moving_s: 1500,
        avg_pace_s_per_km: 300,
        avg_hr: null,
        verdict: null,
        route_geojson: null,
        source: "fit",
        has_gps: false,
      }}
    />,
  );
  expect(screen.getByText("Sat 7 Nov 2026, 16:35")).toBeInTheDocument();
});
