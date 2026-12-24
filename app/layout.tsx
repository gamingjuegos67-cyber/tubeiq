import type { Metadata } from "next";
import { Geist } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const metadata: Metadata = {
  title: "TubeIQ — Herramientas SEO para YouTube",
  description:
    "Investigación de keywords, optimización de vídeos, análisis de competidores y estadísticas de canal para creadores de YouTube.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${geist.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-white"
        >
          Saltar al contenido
        </a>
        <div className="min-h-dvh lg:flex">
          <Sidebar />
          <main id="contenido" className="min-w-0 flex-1 px-4 pb-16 pt-6 sm:px-8 lg:pt-10">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
