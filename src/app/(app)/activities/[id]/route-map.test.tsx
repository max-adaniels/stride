import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RouteMapData } from "@/lib/map/route-data";

const created: FakeMap[] = [];

class FakeMap {
  handlers: Record<string, (e?: unknown) => void> = {};
  sources: Record<string, unknown> = {};
  layers: string[] = [];
  paint: [string, string, unknown][] = [];
  images: string[] = [];
  layout: [string, string, unknown][] = [];
  fitBounds = vi.fn();
  addImage(id: string) {
    this.images.push(id);
  }
  setLayoutProperty(layer: string, prop: string, value: unknown) {
    this.layout.push([layer, prop, value]);
  }
  addControl = vi.fn();
  remove = vi.fn();
  constructor(public opts: unknown) {
    created.push(this);
  }
  on(event: string, a: unknown, b?: () => void) {
    const fn = (typeof a === "function" ? a : b) as (e?: unknown) => void;
    this.handlers[event] = fn;
    if (event === "load") queueMicrotask(fn);
  }
  addSource(id: string, src: unknown) {
    this.sources[id] = src;
  }
  addLayer(layer: { id: string }) {
    this.layers.push(layer.id);
  }
  sourceData: Record<string, unknown[]> = {};
  getSource(id: string) {
    return { setData: (d: unknown) => (this.sourceData[id] ??= []).push(d) };
  }
  setPaintProperty(layer: string, prop: string, value: unknown) {
    this.paint.push([layer, prop, value]);
  }
}
class FakeMarker {
  setLngLat() {
    return this;
  }
  addTo() {
    return this;
  }
  remove() {}
}

const setWorkerUrl = vi.hoisted(() => vi.fn());

vi.mock("maplibre-gl", () => ({
  setWorkerUrl,
  default: {
    Map: FakeMap,
    Marker: FakeMarker,
    NavigationControl: class {},
    AttributionControl: class {},
    LngLatBounds: class {
      constructor(
        public a: unknown,
        public b: unknown,
      ) {}
    },
  },
}));
const theme = vi.hoisted(() => ({ resolved: "light" }));
vi.mock("next-themes", () => ({ useTheme: () => ({ resolvedTheme: theme.resolved }) }));

import { HoverProvider, useHover } from "./hover-context";
import { RouteMap } from "./route-map";

const data: RouteMapData = {
  collection: {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { plain: "#0B6E69", pace: "#2A5DA8", hr: "#3E9B6B", time: "#E0A21B", km: 1 },
        geometry: {
          type: "LineString",
          coordinates: [
            [28, -26],
            [28.001, -26.001],
          ],
        },
      },
    ],
  },
  bounds: [
    [28, -26.001],
    [28.001, -26],
  ],
  start: { lat: -26, lng: 28 },
  finish: { lat: -26.001, lng: 28.001 },
  kmMarkers: [{ km: 1, lat: -26.0005, lng: 28.0005 }],
  samples: [
    { distM: 0, lat: -26, lng: 28 },
    { distM: 1000, lat: -26.001, lng: 28.001 },
  ],
  hasHr: true,
  kmBounds: {
    1: [
      [28, -26.001],
      [28.001, -26],
    ],
    2: [
      [28.0002, -26.0008],
      [28.0008, -26.0002],
    ],
  },
  lines: [
    {
      km: 1,
      coordinates: [
        [28, -26],
        [28.001, -26.001],
      ],
    },
    {
      km: 2,
      coordinates: [
        [28.001, -26.001],
        [28.002, -26.002],
      ],
    },
  ],
};

function Picker() {
  const { setSelectedKm } = useHover();
  return (
    <>
      <button onClick={() => setSelectedKm(2)}>pick 2</button>
      <button onClick={() => setSelectedKm(99)}>pick 99</button>
    </>
  );
}

const renderMap = (d: RouteMapData | null = data) =>
  render(
    <HoverProvider>
      <RouteMap data={d} distanceLabel="8.43 km" />
    </HoverProvider>,
  );

describe("RouteMap", () => {
  beforeEach(() => {
    created.length = 0;
  });

  it("says No route recorded and never builds a map without a route", () => {
    renderMap(null);
    expect(screen.getByText("No route recorded")).toBeInTheDocument();
    expect(created).toHaveLength(0);
  });

  it("points MapLibre at its bundled worker before building the map", async () => {
    setWorkerUrl.mockClear();
    renderMap();
    await waitFor(() => expect(created).toHaveLength(1));
    expect(setWorkerUrl).toHaveBeenCalledTimes(1);
    expect(setWorkerUrl.mock.calls[0][0]).toMatch(/maplibre-gl-worker\.mjs$/);
  });

  it("builds the map once, fits the route and adds the line and arrow layers", async () => {
    renderMap();
    await waitFor(() =>
      expect(created[0]?.layers).toEqual(["route-line-casing", "route-line", "route-arrows"]),
    );
    expect(created).toHaveLength(1);
    expect(created[0].images).toEqual(["route-arrow"]);
    expect(Object.keys(created[0].sources)).toEqual(["route", "route-arrows"]);
    expect(created[0].fitBounds).toHaveBeenCalled();
    expect(created[0].sources["route-arrows"]).toMatchObject({
      data: {
        type: "FeatureCollection",
        features: [
          { type: "Feature", properties: { km: 1 }, geometry: { type: "LineString" } },
          { type: "Feature", properties: { km: 2 }, geometry: { type: "LineString" } },
        ],
      },
    });
    expect(
      screen.getByRole("region", { name: /Route map: start, finish, 8.43 km/ }),
    ).toBeInTheDocument();
  });

  it("toggles the arrow layer visibility without rebuilding the map", async () => {
    renderMap();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    const box = screen.getByRole("checkbox", { name: "Show direction arrows" });
    expect(box).toBeChecked();
    fireEvent.click(box);
    await waitFor(() =>
      expect(created[0].layout).toContainEqual(["route-arrows", "visibility", "none"]),
    );
    fireEvent.click(box);
    await waitFor(() =>
      expect(created[0].layout).toContainEqual(["route-arrows", "visibility", "visible"]),
    );
    expect(created).toHaveLength(1);
  });

  it("adds no arrow layer and does not throw when there are no line runs", async () => {
    renderMap({ ...data, lines: [] });
    await waitFor(() => expect(created[0]?.layers).toEqual(["route-line-casing", "route-line"]));
    expect(created[0].images).toEqual([]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Show direction arrows" }));
    expect(created[0].layout).toEqual([]);
  });

  it("changes colouring without rebuilding the map", async () => {
    renderMap();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    fireEvent.click(screen.getByRole("radio", { name: "Pace" }));
    await waitFor(() =>
      expect(created[0].paint).toContainEqual(["route-line", "line-color", ["get", "pace"]]),
    );
    expect(created).toHaveLength(1);
  });

  describe("selected kilometre", () => {
    const expr = (km: number) => ["case", ["==", ["get", "km"], km], 1, 0.15];
    const renderWithPicker = () =>
      render(
        <HoverProvider>
          <Picker />
          <RouteMap data={data} distanceLabel="8.43 km" />
        </HoverProvider>,
      );

    it("fades other kilometres and fits the selected one, then restores", async () => {
      renderWithPicker();
      await waitFor(() => expect(created[0]?.layers.length).toBe(3));
      created[0].fitBounds.mockClear();
      fireEvent.click(screen.getByText("pick 2"));
      await waitFor(() =>
        expect(created[0].paint).toContainEqual(["route-line", "line-opacity", expr(2)]),
      );
      expect(created[0].paint).toContainEqual(["route-line-casing", "line-opacity", expr(2)]);
      expect(created[0].paint).toContainEqual(["route-arrows", "icon-opacity", expr(2)]);
      expect(created[0].fitBounds).toHaveBeenLastCalledWith(data.kmBounds[2], { padding: 48 });
      expect(screen.getByText("Showing km 2 only")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Show whole route" }));
      await waitFor(() =>
        expect(created[0].paint).toContainEqual(["route-line", "line-opacity", 1]),
      );
      expect(created[0].paint).toContainEqual(["route-arrows", "icon-opacity", 1]);
      expect(created[0].fitBounds).toHaveBeenLastCalledWith(data.bounds, { padding: 32 });
      expect(screen.queryByText("Showing km 2 only")).not.toBeInTheDocument();
      expect(created).toHaveLength(1);
    });

    it("ignores a kilometre with no map data", async () => {
      renderWithPicker();
      await waitFor(() => expect(created[0]?.layers.length).toBe(3));
      created[0].fitBounds.mockClear();
      const before = created[0].paint.length;
      fireEvent.click(screen.getByText("pick 99"));
      await Promise.resolve();
      expect(created[0].paint.length).toBe(before);
      expect(created[0].fitBounds).not.toHaveBeenCalled();
      expect(screen.queryByText("Showing km 99 only")).not.toBeInTheDocument();
    });

    it("does not touch the arrow layer when there are no line runs", async () => {
      render(
        <HoverProvider>
          <Picker />
          <RouteMap data={{ ...data, lines: [] }} distanceLabel="8.43 km" />
        </HoverProvider>,
      );
      await waitFor(() => expect(created[0]?.layers.length).toBe(2));
      fireEvent.click(screen.getByText("pick 2"));
      await waitFor(() =>
        expect(created[0].paint).toContainEqual(["route-line", "line-opacity", expr(2)]),
      );
      expect(created[0].paint.some(([l]) => l === "route-arrows")).toBe(false);
    });

    it("re-applies the selection when the map is rebuilt", async () => {
      const { rerender } = render(
        <HoverProvider>
          <Picker />
          <RouteMap data={data} distanceLabel="8.43 km" />
        </HoverProvider>,
      );
      await waitFor(() => expect(created[0]?.layers.length).toBe(3));
      fireEvent.click(screen.getByText("pick 2"));
      await waitFor(() => expect(created[0].paint.length).toBeGreaterThan(0));
      rerender(
        <HoverProvider>
          <Picker />
          <RouteMap data={{ ...data }} distanceLabel="8.43 km" />
        </HoverProvider>,
      );
      await waitFor(() => expect(created).toHaveLength(2));
      await waitFor(() => expect(created[1].layers.length).toBe(3));
      await waitFor(() =>
        expect(created[1].paint).toContainEqual(["route-line", "line-opacity", expr(2)]),
      );
      expect(created[1].paint).toContainEqual(["route-arrows", "icon-opacity", expr(2)]);
      expect(created[1].fitBounds).toHaveBeenLastCalledWith(data.kmBounds[2], { padding: 48 });
    });
  });

  it("removes the map on unmount", async () => {
    const { unmount } = renderMap();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    unmount();
    expect(created[0].remove).toHaveBeenCalled();
  });

  it("uses OpenStreetMap tiles when no MapTiler key is set", async () => {
    renderMap();
    await waitFor(() => expect(created).toHaveLength(1));
    expect(JSON.stringify((created[0].opts as { style: unknown }).style)).toContain(
      "openstreetmap.org",
    );
  });
});

describe("RouteMap route drawing", () => {
  beforeEach(() => {
    created.length = 0;
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("draws the route from start to finish, then shows it whole", async () => {
    renderMap();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    expect(created[0].sources.route).toMatchObject({ data: { features: [] } });
    vi.advanceTimersByTime(1300);
    expect(created[0].sourceData.route?.at(-1)).toEqual(data.collection);
    expect(created[0].sourceData.route!.length).toBeGreaterThan(2);
  });

  it("shows the whole route at once under reduced motion", async () => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes("reduce"),
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia;
    renderMap();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    expect(created[0].sources.route).toMatchObject({ data: data.collection });
    vi.advanceTimersByTime(1300);
    expect(created[0].sourceData.route).toBeUndefined();
  });
});

describe("RouteMap map style per theme", () => {
  it("uses the dark map style for a dark theme such as Night run", async () => {
    created.length = 0;
    vi.stubEnv("NEXT_PUBLIC_MAPTILER_KEY", "test-key");
    theme.resolved = "night";
    try {
      renderMap();
      await waitFor(() => expect(created).toHaveLength(1));
      expect((created[0].opts as { style: string }).style).toContain("streets-v2-dark");
    } finally {
      theme.resolved = "light";
      vi.unstubAllEnvs();
    }
  });
});

describe("RouteMap without distance samples", () => {
  it("does not crash when hovered if the route has no distance samples", async () => {
    created.length = 0;
    const noSamples = { ...data, samples: [] };
    expect(() => renderMap(noSamples)).not.toThrow();
    await waitFor(() => expect(created[0]?.layers.length).toBe(3));
    // The mousemove handler registered on the line layer must tolerate an empty sample list.
    const handler = created[0].handlers.mousemove;
    expect(() => handler?.({ lngLat: { lng: 28, lat: -26 } })).not.toThrow();
  });
});
