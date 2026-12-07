import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PAPAFADHEL Padel — Americano 21",
    short_name: "PAPAFADHEL",
    description:
      "Aplikasi rotasi Fair Americano 21 poin, papan skor full-screen courtside, dan klasemen grup padel PAPAFADHEL.",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#070B14",
    theme_color: "#070B14",
    categories: ["sports", "utilities"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
