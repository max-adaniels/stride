import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { parseRange as parseBodyRange } from "@/lib/trends/range";
import { CountUp } from "@/components/count-up";
import { StreakFlame } from "@/components/streak-flame";
import { TrendChart } from "@/components/trend-chart";
import { buildDashboard } from "@/lib/trends/dashboard";
import { buildTrends, parseRange } from "@/lib/trends/range";
import { runOn } from "@/lib/trends/test-helpers";
import { DashboardView } from "./(home)/dashboard-view";
import { BodyView } from "./body/body-view";
import { DetailsForm } from "./body/details-form";
import { EntriesTable } from "./body/entries-table";
import { MeasurementForm } from "./body/measurement-form";
import { RhrSuggestion } from "./body/rhr-suggestion";
import { TrendsView } from "./trends/trends-view";

/**
 * Server components may pass only serialisable props to a client component; a function prop
 * makes Next refuse to render the page. jsdom rendering never sees that boundary, so walk the
 * element tree the server views return and check every prop handed to a client component.
 * Client components are never expanded (they use hooks and run in the browser).
 */
function functionPropsTo(
  node: ReactNode,
  target: unknown,
  out: string[] = [],
  clients: unknown[] = [target],
): string[] {
  if (Array.isArray(node)) {
    for (const n of node) functionPropsTo(n, target, out, clients);
    return out;
  }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === target) {
    for (const [k, v] of Object.entries(el.props)) if (typeof v === "function") out.push(k);
  }
  // Server components in these views are plain functions; expand them to reach the chart.
  if (typeof el.type === "function" && !clients.includes(el.type)) {
    functionPropsTo((el.type as (p: unknown) => ReactNode)(el.props), target, out, clients);
  }
  functionPropsTo(el.props.children as ReactNode, target, out, clients);
  return out;
}

vi.mock("./body/actions", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02";
const runs = [runOn("2026-11-24"), runOn("2026-12-01")];

describe("server views hand the client chart only serialisable props", () => {
  it("Dashboard", () => {
    const tree = DashboardView({
      data: {
        timeZone: TZ,
        numbers: buildDashboard(runs, { today: TODAY, timeZone: TZ }),
        lastRunPieces: [],
        lastRun: {
          id: "a1",
          name: "Run",
          startedAt: "2026-12-01T05:00:00Z",
          distanceM: 5000,
          movingS: 1800,
          paceSPerKm: 360,
          verdict: "solid",
          route: null,
          topFinding: null,
        },
        bests: [],
      },
    });
    const clients = [TrendChart, CountUp, StreakFlame];
    for (const client of clients) {
      expect(functionPropsTo(tree, client, [], clients)).toEqual([]);
    }
  });

  it("Trends", () => {
    const trends = buildTrends(runs, parseRange("12w", TODAY), { today: TODAY, timeZone: TZ });
    expect(functionPropsTo(TrendsView({ trends }), TrendChart)).toEqual([]);
  });

  it("Body", () => {
    const tree = BodyView({
      data: {
        timeZone: TZ,
        today: TODAY,
        userId: "u1",
        range: parseBodyRange("12w", TODAY),
        details: { heightCm: 178, sex: null, restingHr: 55 },
        entries: [
          {
            id: "b1",
            measuredOn: "2026-11-30",
            weightKg: 72,
            bodyFatPct: null,
            restingHr: 52,
            note: null,
          },
        ],
        suggestion: { entryId: "b1", value: 52 },
      },
    });
    const clients = [TrendChart, DetailsForm, EntriesTable, MeasurementForm, RhrSuggestion];
    for (const client of clients) {
      expect(functionPropsTo(tree, client, [], clients)).toEqual([]);
    }
  });
});
