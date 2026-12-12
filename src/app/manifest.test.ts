import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("web app manifest", () => {
  it("installs as a standalone app that opens on the Dashboard", () => {
    const m = manifest();
    expect(m).toMatchObject({
      name: "Stride",
      short_name: "Stride",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#f6f4ef",
      theme_color: "#0b6e69",
    });
  });

  it("lists 192 and 512 icons and a maskable one", () => {
    expect(manifest().icons).toEqual([
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ]);
  });
});
