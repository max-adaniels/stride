import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { TrendChart } from "@/components/trend-chart";
import { buildDashboard } from "@/lib/trends/dashboard";
import { buildTrends, parseRange } from "@/lib/trends/range";
import { runOn } from "@/lib/trends/test-helpers";
import { DashboardView } from "./(home)/dashboard-view";
import { TrendsView } from "./trends/trends-view";

/**
 * Server components may pass only serialisable props to a client component; a function prop
 * makes Next refuse to render the page. jsdom rendering never sees that boundary, so walk the
 * element tree the server views return and check every prop handed to the client chart.
 */
function functionPropsTo(node: ReactNode, target: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const n of node) functionPropsTo(n, target, out);
    return out;
  }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === target) {
    for (const [k, v] of Object.entries(el.props)) if (typeof v === "function") out.push(k);
  }
  // Server components in these views are plain functions; expand them to reach the chart.
  if (typeof el.type === "function" && el.type !== target) {
    functionPropsTo((el.type as (p: unknown) => ReactNode)(el.props), target, out);
  }
  functionPropsTo(el.props.children as ReactNode, target, out);
  return out;
}

const TZ = "Africa/Johannesburg";
const TODAY = "2026-12-02";
const runs = [runOn("2026-11-24"), runOn("2026-12-01")];

describe("server views hand the client chart only serialisable props", () => {
  it("Dashboard", () => {
    const tree = DashboardView({
      data: {
        timeZone: TZ,
        numbers: buildDashboard(runs, { today: TODAY, timeZone: TZ }),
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
    expect(functionPropsTo(tree, TrendChart)).toEqual([]);
  });

  it("Trends", () => {
    const trends = buildTrends(runs, parseRange("12w", TODAY), { today: TODAY, timeZone: TZ });
    expect(functionPropsTo(TrendsView({ trends }), TrendChart)).toEqual([]);
  });
});
