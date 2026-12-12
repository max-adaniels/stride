import type { MetadataRoute } from "next";
import { ICON_PAPER, ICON_TEAL } from "@/lib/app-icon";

/** Lets the phone install Stride as an app that opens on the Dashboard. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Stride",
    short_name: "Stride",
    description: "A private running log with honest coaching feedback.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: ICON_PAPER,
    theme_color: ICON_TEAL,
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
