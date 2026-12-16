"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "next-themes";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { PrivacyZone } from "@/lib/map/privacy";
import { mapStyle } from "@/lib/map/style";
import { animateFrames, prefersReducedMotion } from "@/lib/motion";
import { isDarkTheme } from "@/lib/themes";

/* eslint-disable @typescript-eslint/no-explicit-any -- MapLibre is loaded on demand, so its types are kept loose here. */

type Draft = { lat: number; lng: number; radiusM: number };

/** A circle as a 64-point GeoJSON polygon, in local metres around its centre. */
function circle(lat: number, lng: number, radiusM: number, kind: "zone" | "draft") {
  const coords: [number, number][] = [];
  const mPerDegLat = 111_195;
  const mPerDegLng = mPerDegLat * Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * 2 * Math.PI;
    coords.push([
      lng + (radiusM * Math.cos(a)) / mPerDegLng,
      lat + (radiusM * Math.sin(a)) / mPerDegLat,
    ]);
  }
  return {
    type: "Feature" as const,
    properties: { kind },
    geometry: { type: "Polygon" as const, coordinates: [coords] },
  };
}

/** Zones and the draft as circles; `scale` below 1 shrinks each around its centre (grow-in). */
export function circles(zones: PrivacyZone[], draft: Draft | null, scale = 1) {
  const features = zones.map((z) => circle(z.lat, z.lng, z.radiusM * scale, "zone"));
  if (draft && Math.abs(draft.lat) <= 90 && Math.abs(draft.lng) <= 180 && draft.radiusM > 0)
    features.push(circle(draft.lat, draft.lng, draft.radiusM * scale, "draft"));
  return { type: "FeatureCollection" as const, features };
}

/**
 * Map for placing a privacy zone: shows existing zones and the one being added, and reports
 * where it was clicked. Starts on `center` at street level, or on the whole world.
 */
export function ZoneMap({
  center,
  zones,
  draft,
  onPick,
}: {
  center: [number, number] | null;
  zones: PrivacyZone[];
  draft: Draft | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const readyRef = useRef(false);
  const onPickRef = useRef(onPick);
  const inputRef = useRef({ zones, draft });
  const stopGrow = useRef<(() => void) | null>(null);
  // Map event handlers read the latest values through refs; update them after each render,
  // before the effects below run.
  useLayoutEffect(() => {
    onPickRef.current = onPick;
    inputRef.current = { zones, draft };
  });
  const { resolvedTheme } = useTheme();
  const dark = isDarkTheme(resolvedTheme);

  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    void (async () => {
      const mod: any = await import("maplibre-gl");
      const maplibregl = mod.default ?? mod;
      if (cancelled || !container.current) return;
      // MapLibre 6 does not find its own worker under Next.js; without this it requests the page URL.
      mod.setWorkerUrl(
        new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
      );
      const map = new maplibregl.Map({
        container: container.current,
        style: mapStyle({ key: process.env.NEXT_PUBLIC_MAPTILER_KEY, dark }),
        center: center ? [center[1], center[0]] : [0, 20],
        zoom: center ? 14 : 1,
        attributionControl: false,
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
      map.getCanvas().style.cursor = "crosshair";
      map.on("click", (e: any) => onPickRef.current(e.lngLat.lat, e.lngLat.lng));
      map.on("load", () => {
        if (cancelled) return;
        // Zones grow from their centres when the map opens; under Reduce Motion they are drawn whole.
        const grow = !prefersReducedMotion();
        const { zones: z, draft: d } = inputRef.current;
        map.addSource("zones", { type: "geojson", data: circles(z, d, grow ? 0 : 1) });
        if (grow)
          stopGrow.current = animateFrames(500, (p) => {
            const latest = inputRef.current;
            map.getSource("zones")?.setData(circles(latest.zones, latest.draft, p));
          });
        map.addLayer({
          id: "zones-fill",
          type: "fill",
          source: "zones",
          paint: {
            "fill-color": ["match", ["get", "kind"], "draft", "#E0A21B", "#0B6E69"],
            "fill-opacity": 0.2,
          },
        });
        map.addLayer({
          id: "zones-line",
          type: "line",
          source: "zones",
          paint: {
            "line-color": ["match", ["get", "kind"], "draft", "#E0A21B", "#0B6E69"],
            "line-width": 2,
          },
        });
        readyRef.current = true;
      });
    })();
    return () => {
      cancelled = true;
      stopGrow.current?.();
      stopGrow.current = null;
      readyRef.current = false;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // The map is built once per theme; zones and the draft are pushed in by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark]);

  useEffect(() => {
    if (!readyRef.current) return;
    // A change while the zones are still growing shows them whole at once.
    stopGrow.current?.();
    stopGrow.current = null;
    mapRef.current?.getSource("zones")?.setData(circles(zones, draft));
  }, [zones, draft]);

  return (
    <div
      ref={container}
      role="region"
      aria-label="Map for placing a privacy zone"
      className="h-64 w-full overflow-hidden rounded-card border-card md:h-80"
    />
  );
}
