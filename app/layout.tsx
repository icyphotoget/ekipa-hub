// app/layout.tsx
import "./globals.css";
import type { Metadata } from "next";
import ServiceWorkerClient from "./service-worker-client";

export const metadata: Metadata = {
  title: "Rage – ekipa hub",
  description: "Privatni dnevni boravak za tvoju ekipu.",
  manifest: "/manifest.webmanifest",
  themeColor: "#020617",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="hr">
      <body className="min-h-screen bg-slate-950 text-slate-50 antialiased">
        {/* registracija service workera + (kasnije može i install button) */}
        <ServiceWorkerClient />
        {children}
      </body>
    </html>
  );
}
