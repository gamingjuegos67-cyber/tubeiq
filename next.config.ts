import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Direcciones de este PC en la red local, para abrir TubeIQ desde el teléfono.
const lanAddresses = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((a) => a.family === "IPv4" && !a.internal)
  .map((a) => a.address);

const nextConfig: NextConfig = {
  // app privada: ni en buscadores ni dentro de otras páginas
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
  allowedDevOrigins: lanAddresses,
  // a la derecha, para que no tape el botón de modelo del menú
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
