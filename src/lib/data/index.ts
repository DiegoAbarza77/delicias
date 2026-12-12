"use client";
import { useSyncExternalStore } from "react";
import type { Role } from "../types";
import type { DataSource } from "./contracts";
import { demoSource } from "./demo";
import { remoteRole, remoteSource } from "./remote";

// Dos modos, elegidos al cargar la página. Cambiar de modo siempre recarga la página (location.assign),
// así nunca se mezclan datos de demostración con datos reales.
export type Mode = "demo" | "business";
const MODE_KEY = "pp_mode";

export function getMode(): Mode {
  try {
    return typeof window !== "undefined" && localStorage.getItem(MODE_KEY) === "business" ? "business" : "demo";
  } catch {
    return "demo";
  }
}
export function setMode(m: Mode) {
  try {
    localStorage.setItem(MODE_KEY, m);
  } catch {}
}

export const mode: Mode = getMode();
export const data: DataSource = mode === "business" ? remoteSource : demoSource;

export function useData() {
  return useSyncExternalStore(data.subscribe, data.getSnapshot, data.getServerSnapshot);
}

// --- Sesión del Modo Demo (el rol se elige libremente; no hay seguridad real aquí) ---
const ROLE_KEY = "pp_demo_role";
const roleListeners = new Set<() => void>();
const readDemoRole = (): Role | null => {
  try {
    const v = localStorage.getItem(ROLE_KEY);
    return v === "attendance" || v === "chef" ? v : null;
  } catch {
    return null;
  }
};

export function setDemoRole(role: Role | null) {
  try {
    if (role) localStorage.setItem(ROLE_KEY, role);
    else localStorage.removeItem(ROLE_KEY);
  } catch {}
  roleListeners.forEach((l) => l());
}

const demoRole = {
  subscribe(l: () => void) {
    roleListeners.add(l);
    return () => roleListeners.delete(l);
  },
  getSnapshot: readDemoRole as () => Role | null | undefined,
};

/** undefined = aún no se sabe (servidor / hidratando / esperando a la API). */
export function useRole(): Role | null | undefined {
  const src = mode === "business" ? remoteRole : demoRole;
  return useSyncExternalStore(src.subscribe, src.getSnapshot, () => undefined);
}

/** Cierra la sesión (en Negocio, también en el servidor) y vuelve a la portada. */
export async function signOut() {
  if (mode === "business") {
    await fetch("/api/auth/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).catch(() => {});
  } else {
    setDemoRole(null);
  }
  // Recarga completa a propósito: limpia todo el estado en memoria al cerrar sesión.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}
