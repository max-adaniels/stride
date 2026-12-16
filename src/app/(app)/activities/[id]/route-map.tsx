"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { MapPinOff } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createArrowImage } from "@/lib/map/arrow-image";
import type { ColourMode } from "@/lib/map/colour-route";
import type { RouteMapData } from "@/lib/map/route-data";
import { partialCollection } from "@/lib/map/route-draw";
import { mapStyle } from "@/lib/map/style";
import { animateFrames, prefersReducedMotion } from "@/lib/motion";
import { isDarkTheme } from "@/lib/themes";
import { useHover } from "./hover-context";
import { MapControls } from "./map-controls";

/* eslint-disable @typescript-eslint/no-explicit-any -- MapLibre is loaded on demand, so its types are kept loose here. */

function dot(size: number, background: string, text?: string): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  Object.assign(el.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "9999px",
    background,
    border: "2px solid #fff",
    boxShadow: "0 1px 2px rgba(0,0,0,0.4)",
    color: "#fff",
    fontSize: "10px",
    fontWeight: "600",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  });
  if (text) el.textContent = text;
  return el;
}

/** Fades every kilometre except the selected one; null restores full opacity. */
function applyOpacity(map: any, km: number | null, hasArrows: boolean) {
  const opacity = km == null ? 1 : ["case", ["==", ["get", "km"], km], 1, 0.15];
  map.setPaintProperty("route-line", "line-opacity", opacity);
  map.setPaintProperty("route-line-casing", "line-opacity", opacity);
  if (hasArrows) map.setPaintProperty("route-arrows", "icon-opacity", opacity);
}

function nearestByDistance(samples: RouteMapData["samples"], distM: number) {
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].distM >= distM) hi = mid;
    else lo = mid;
  }
  return Math.abs(samples[lo].distM - distM) <= Math.abs(samples[hi].distM - distM)
    ? samples[lo]
    : samples[hi];
}

function nearestByPosition(samples: RouteMapData["samples"], lng: number, lat: number) {
  const k = Math.cos((lat * Math.PI) / 180);
  let best = samples[0];
  let bestD = Infinity;
  for (const s of samples) {
    const d = ((s.lng - lng) * k) ** 2 + (s.lat - lat) ** 2;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function RouteMap({
  data,
  distanceLabel,
  hiddenByZones = false,
}: {
  data: RouteMapData | null;
  distanceLabel: string;
  /** The route exists but every part of it is inside the owner's privacy zones. */
  hiddenByZones?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const libRef = useRef<any>(null);
  const readyRef = useRef(false);
  const hoverMarker = useRef<any>(null);
  const stopDraw = useRef<(() => void) | null>(null);
  const [mode, setMode] = useState<ColourMode>("plain");
  const modeRef = useRef(mode);
  const [arrows, setArrows] = useState(true);
  const arrowsRef = useRef(arrows);
  const hasArrowsRef = useRef(false);
  const { resolvedTheme } = useTheme();
  const dark = isDarkTheme(resolvedTheme);
  const { hoverDistM, setHoverDistM, selectedKm, setSelectedKm } = useHover();
  const setHoverRef = useRef(setHoverDistM);
  // A kilometre with no map data is ignored, so the map and the chip never show it.
  const activeKm = selectedKm != null && data?.kmBounds[selectedKm] ? selectedKm : null;
  const activeKmRef = useRef(activeKm);
  // Map event handlers read the latest values through refs; update them after each render,
  // before the effects below run.
  useLayoutEffect(() => {
    setHoverRef.current = setHoverDistM;
    activeKmRef.current = activeKm;
  });

  useEffect(() => {
    if (!data || !container.current) return;
    let cancelled = false;

    void (async () => {
      const mod: any = await import("maplibre-gl");
      const maplibregl = mod.default ?? mod;
      if (cancelled || !container.current) return;
      libRef.current = maplibregl;
      // MapLibre 6 does not find its own worker under Next.js; without this it requests the page URL.
      mod.setWorkerUrl(
        new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
      );

      const map = new maplibregl.Map({
        container: container.current,
        style: mapStyle({ key: process.env.NEXT_PUBLIC_MAPTILER_KEY, dark }),
        attributionControl: false,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-left");

      map.on("load", () => {
        if (cancelled) return;
        // The route draws itself from start to finish; under Reduce Motion it is shown whole.
        const animate = !prefersReducedMotion();
        map.addSource("route", {
          type: "geojson",
          data: animate ? partialCollection(data.collection, 0) : data.collection,
        });
        map.addLayer({
          id: "route-line-casing",
          type: "line",
          source: "route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#ffffff", "line-width": 8 },
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": ["get", modeRef.current], "line-width": 4 },
        });
        if (data.lines.length > 0) {
          map.addImage("route-arrow", createArrowImage(), { pixelRatio: 2 });
          map.addSource("route-arrows", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: data.lines.map((l) => ({
                type: "Feature",
                properties: { km: l.km },
                geometry: { type: "LineString", coordinates: l.coordinates },
              })),
            },
          });
          map.addLayer({
            id: "route-arrows",
            type: "symbol",
            source: "route-arrows",
            layout: {
              "symbol-placement": "line",
              "symbol-spacing": 96,
              "icon-image": "route-arrow",
              "icon-size": 1,
              "icon-rotation-alignment": "map",
              "icon-overlap": "always",
              visibility: arrowsRef.current && !animate ? "visible" : "none",
            },
          });
          hasArrowsRef.current = true;
        }
        readyRef.current = true;

        const km = activeKmRef.current;
        if (km != null && data.kmBounds[km]) {
          applyOpacity(map, km, hasArrowsRef.current);
          map.fitBounds(data.kmBounds[km], { padding: 48 });
        } else {
          map.fitBounds(data.bounds, { padding: 32, duration: 0 });
        }
        // Start, finish and kilometre pins pop in once the line has reached them.
        const pin = (el: HTMLElement, lng: number, lat: number) => {
          if (animate) el.classList.add("map-pin-pop");
          new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map);
        };
        const showPins = () => {
          if (cancelled) return;
          pin(dot(16, "#2F7D4F"), data.start.lng, data.start.lat);
          pin(dot(16, "#16191D"), data.finish.lng, data.finish.lat);
          for (const m of data.kmMarkers) pin(dot(20, "#0B6E69", String(m.km)), m.lng, m.lat);
          if (animate && hasArrowsRef.current)
            map.setLayoutProperty(
              "route-arrows",
              "visibility",
              arrowsRef.current ? "visible" : "none",
            );
        };
        if (animate) {
          stopDraw.current = animateFrames(
            1200,
            (p) => map.getSource("route")?.setData(partialCollection(data.collection, p)),
            showPins,
          );
        } else {
          showPins();
        }

        map.on("mousemove", "route-line", (e: any) => {
          if (data.samples.length === 0) return;
          const s = nearestByPosition(data.samples, e.lngLat.lng, e.lngLat.lat);
          setHoverRef.current(s.distM);
        });
        map.on("mouseleave", "route-line", () => setHoverRef.current(null));
      });
    })();

    return () => {
      cancelled = true;
      stopDraw.current?.();
      stopDraw.current = null;
      readyRef.current = false;
      hasArrowsRef.current = false;
      hoverMarker.current?.remove();
      hoverMarker.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [data, dark]);

  useEffect(() => {
    modeRef.current = mode;
    if (readyRef.current)
      mapRef.current?.setPaintProperty("route-line", "line-color", ["get", mode]);
  }, [mode]);

  useEffect(() => {
    arrowsRef.current = arrows;
    if (readyRef.current && hasArrowsRef.current)
      mapRef.current?.setLayoutProperty("route-arrows", "visibility", arrows ? "visible" : "none");
  }, [arrows]);

  useEffect(() => {
    const map = mapRef.current;
    if (!data || !map || !readyRef.current) return;
    applyOpacity(map, activeKm, hasArrowsRef.current);
    if (activeKm != null) map.fitBounds(data.kmBounds[activeKm], { padding: 48 });
    else map.fitBounds(data.bounds, { padding: 32 });
  }, [activeKm, data]);

  useEffect(() => {
    const map = mapRef.current;
    const lib = libRef.current;
    if (!data || !map || !lib || !readyRef.current || data.samples.length === 0) return;
    if (hoverDistM == null) {
      hoverMarker.current?.remove();
      hoverMarker.current = null;
      return;
    }
    const s = nearestByDistance(data.samples, hoverDistM);
    if (!hoverMarker.current) {
      hoverMarker.current = new lib.Marker({ element: dot(14, "#E0A21B") });
      hoverMarker.current.setLngLat([s.lng, s.lat]).addTo(map);
    } else {
      hoverMarker.current.setLngLat([s.lng, s.lat]);
    }
  }, [hoverDistM, data]);

  if (!data) {
    return (
      <div className="card flex items-center gap-3 p-4 text-muted">
        <MapPinOff aria-hidden size={24} strokeWidth={1.75} />
        <p>{hiddenByZones ? "This route is inside your privacy zones." : "No route recorded"}</p>
      </div>
    );
  }

  return (
    <section
      role="region"
      aria-label={`Route map: start, finish, ${distanceLabel}`}
      className="space-y-3"
    >
      <h2 className="text-xl md:text-[22px]">Route</h2>
      <div
        ref={container}
        className="h-80 w-full overflow-hidden rounded-card border-card bg-surface-2 md:h-[440px]"
      />
      <MapControls
        mode={mode}
        onModeChange={setMode}
        hasHr={data.hasHr}
        arrows={arrows}
        onArrowsChange={setArrows}
        selectedKm={activeKm}
        onClearSelection={() => setSelectedKm(null)}
      />
    </section>
  );
}
