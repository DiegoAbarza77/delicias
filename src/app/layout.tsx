import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Delicias PiliPili",
  description: "Pedidos y producción de la pastelería",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "PiliPili", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#5e3b28" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // La política de seguridad (CSP) usa un código distinto por petición (nonce): exige renderizar en cada solicitud.
  await connection();
  return (
    <html lang="es">
      <body className="text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
