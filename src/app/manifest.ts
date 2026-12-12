import type { MetadataRoute } from "next";

// Permite instalar la app en la pantalla de inicio del celular o tablet (se abre a pantalla completa, con su ícono).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Delicias PiliPili",
    short_name: "PiliPili",
    description: "Pedidos y producción de la pastelería",
    lang: "es-CL",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf7f2",
    theme_color: "#5e3b28",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
