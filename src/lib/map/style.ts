export type RasterStyle = {
  version: 8;
  sources: Record<
    string,
    { type: "raster"; tiles: string[]; tileSize: number; attribution: string; maxzoom: number }
  >;
  layers: { id: string; type: "raster"; source: string }[];
};

/**
 * Basemap style. With a MapTiler key it returns that service's style URL; without one
 * (local development) it returns an inline OpenStreetMap raster style.
 */
export function mapStyle(opts: { key: string | undefined; dark: boolean }): string | RasterStyle {
  if (opts.key) {
    const id = opts.dark ? "streets-v2-dark" : "streets-v2";
    return `https://api.maptiler.com/maps/${id}/style.json?key=${opts.key}`;
  }
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [{ id: "osm", type: "raster", source: "osm" }],
  };
}
