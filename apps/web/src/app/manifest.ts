import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fourgo — Book a cargo van",
    short_name: "Fourgo",
    description: "Book a cargo van in under 60 seconds. Fixed prices, verified drivers, live tracking.",
    start_url: "/app",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#16255C",
    orientation: "portrait",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Book a van", url: "/app/book" },
      { name: "Driver app", url: "/driver" },
    ],
  };
}
