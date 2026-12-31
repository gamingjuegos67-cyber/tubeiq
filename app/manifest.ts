import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TubeIQ",
    short_name: "TubeIQ",
    description: "Herramientas para creadores de YouTube",
    lang: "es",
    start_url: "/",
    display: "standalone",
    background_color: "#0a0b0d",
    theme_color: "#0a0b0d",
    icons: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
