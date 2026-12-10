import { describe, expect, it } from "vitest";
import type { History } from "./load";
import { makeRun } from "./test-helpers";
import { buildComparisonView, newBests } from "./view";

const self = makeRun({ id: "self", startedAt: "2026-12-01T07:00:00Z", movingS: 1750 });
const earlier = (i: number, over = {}) =>
  makeRun({ id: `e${i}`, startedAt: `2026-11-${10 + i}T07:00:00Z`, ...over });
const history = (over: Partial<History> = {}): History => ({
  similar: [],
  earlierBests: {},
  hasEarlierRun: true,
  ...over,
});

describe("newBests", () => {
  it("lists bests strictly better than before, longest by distance", () => {
    expect(
      newBests({ "5km": 1850, "1km": 330, longest: 5000 }, { "5km": 1900, longest: 6000 }, true),
    ).toEqual([
      { label: "1km", value: 330, previous: null },
      { label: "5km", value: 1850, previous: 1900 },
    ]);
  });

  it("is empty on a tie or the first run ever", () => {
    expect(newBests({ "5km": 1900 }, { "5km": 1900 }, true)).toEqual([]);
    expect(newBests({ "5km": 1850 }, {}, false)).toEqual([]);
  });
});

describe("buildComparisonView", () => {
  it("compares with the most recent, the best and the last five", () => {
    const fast = earlier(1, { movingS: 1700 });
    const view = buildComparisonView(
      self,
      history({ similar: [earlier(3), earlier(2), fast] }),
      {},
    );
    expect(view.similarCount).toBe(3);
    expect(view.recent?.run.id).toBe("e3");
    expect(view.best?.run.id).toBe("e1");
    expect(view.lastFive?.aggregate.count).toBe(3);
    expect(view.recent?.rows.find((r) => r.metric === "pace")?.text).toBe("2.8% faster");
  });

  it("has no last-five comparison with one similar run", () => {
    const view = buildComparisonView(self, history({ similar: [earlier(1)] }), {});
    expect(view.similarCount).toBe(1);
    expect(view.recent).not.toBeNull();
    expect(view.lastFive).toBeNull();
  });

  it("finds the same route, with the fastest and the latest time", () => {
    const away = earlier(4, { startLat: 52.5 });
    const view = buildComparisonView(
      self,
      history({ similar: [away, earlier(3, { movingS: 1900 }), earlier(2, { movingS: 1800 })] }),
      {},
    );
    expect(view.route).toMatchObject({ count: 2 });
    expect(view.route?.recent.id).toBe("e3");
    expect(view.route?.fastest.id).toBe("e2");
  });

  it("shows a route with one earlier run", () => {
    const view = buildComparisonView(self, history({ similar: [earlier(1)] }), {});
    expect(view.route?.count).toBe(1);
  });

  it("has no route without GPS", () => {
    const view = buildComparisonView(
      { ...self, startLat: null, startLng: null },
      history({ similar: [earlier(1)] }),
      {},
    );
    expect(view.route).toBeNull();
  });

  it("includes personal bests", () => {
    const view = buildComparisonView(self, history({ earlierBests: { "5km": 1900 } }), {
      "5km": 1850,
    });
    expect(view.personalBests).toEqual([{ label: "5km", value: 1850, previous: 1900 }]);
  });
});
