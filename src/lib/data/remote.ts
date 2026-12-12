"use client";
import type { DataState, Order, OrderInput, Role } from "../types";
import type { DataSource } from "./contracts";

// Modo Negocio: el navegador NO toca la base de datos. Todo pasa por /api/* con una cookie de sesión
// httpOnly (que este código ni siquiera puede leer). Se sincroniza por avisos de Realtime y, siempre,
// por consulta periódica y al volver a la pestaña.

const EMPTY: DataState = { ready: false, orders: [], notes: [], shopping: [], catalog: [], expenses: [] };
const POLL_MS = 10_000;

let state: DataState = EMPTY;
let role: Role | null | undefined = undefined; // undefined = aún no se sabe
let lastText = "";
let started = false;
let inflight: Promise<void> | null = null;
let queued = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function refresh(): Promise<void> {
  if (inflight) {
    queued = true;
    return inflight;
  }
  inflight = (async () => {
    try {
      const res = await fetch("/api/data", { cache: "no-store", credentials: "same-origin" });
      if (res.status === 401) {
        role = null;
        state = EMPTY;
        lastText = "";
      } else if (res.ok) {
        const text = await res.text();
        if (text === lastText && role !== undefined) return; // sin cambios: no se vuelve a pintar
        lastText = text;
        const j = JSON.parse(text) as { role: Role; data: DataState };
        role = j.role;
        state = { ...j.data, ready: true };
      }
      // otros códigos (503, 500…) o sin red: se conserva lo último que se vio
    } catch {
      // sin conexión: se conserva lo último y se reintenta en el siguiente ciclo
    } finally {
      inflight = null;
      emit();
      if (queued) {
        queued = false;
        void refresh();
      }
    }
  })();
  return inflight;
}

async function startRealtime() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return;
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    // Canal público que SOLO transporta el aviso "algo cambió" (sin datos): cada pantalla vuelve a pedir lo suyo a la API.
    client.channel("pp-changes").on("broadcast", { event: "changed" }, () => void refresh()).subscribe();
  } catch {
    // el sondeo periódico cubre la sincronización
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  void refresh();
  setInterval(() => document.visibilityState === "visible" && void refresh(), POLL_MS);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void refresh());
  window.addEventListener("focus", () => void refresh());
  void startRealtime();
}

async function act(action: string, input: unknown): Promise<unknown> {
  const res = await fetch("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, input }),
    cache: "no-store",
    credentials: "same-origin",
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; result?: unknown };
  if (res.status === 401) {
    role = null;
    state = EMPTY;
    lastText = "";
    emit();
    throw new Error("Tu sesión expiró. Vuelve a ingresar.");
  }
  if (!res.ok) throw new Error(body.error ?? "No se pudo completar la acción");
  await refresh();
  return body.result;
}

type ImageChange = { kind: "keep" } | { kind: "remove" } | { kind: "set"; dataUrl: string };
function split(input: OrderInput, current?: Order): { data: Omit<OrderInput, "reference_image_url">; image: ImageChange } {
  const { reference_image_url: img, ...data } = input;
  if (img === (current?.reference_image_url ?? null)) return { data, image: { kind: "keep" } };
  if (img === null) return { data, image: { kind: "remove" } };
  return { data, image: img.startsWith("data:") ? { kind: "set", dataUrl: img } : { kind: "keep" } };
}

export const remoteSource: DataSource = {
  subscribe(l) {
    listeners.add(l);
    start();
    return () => listeners.delete(l);
  },
  getSnapshot: () => state,
  getServerSnapshot: () => EMPTY,

  orders: {
    async create(input) {
      const r = (await act("orders.create", split(input))) as { id: string };
      return state.orders.find((o) => o.id === r.id) as Order;
    },
    async update(id, input) {
      await act("orders.update", { id, ...split(input, state.orders.find((o) => o.id === id)) });
    },
    async setStatus(id, status) { await act("orders.setStatus", { id, status }); },
    async acknowledgeModified(id) { await act("orders.acknowledgeModified", { id }); },
    async setFinishedImage(id, dataUrl) { await act("orders.setFinishedImage", { id, dataUrl }); },
    async markDelivered(id) { await act("orders.markDelivered", { id }); },
    async remove(id) { await act("orders.remove", { id }); },
  },
  notes: {
    // El autor lo decide el servidor según la sesión; el rol que llega aquí no se envía.
    async add(orderId, _role, message) { await act("notes.add", { orderId, message }); },
    async markReadFor(orderId) { await act("notes.markRead", { orderId }).catch(() => {}); },
  },
  shopping: {
    async add(input) { await act("shopping.add", input); },
    async markBought(id, cost) { await act("shopping.markBought", { id, cost }); },
    async remove(id) { await act("shopping.remove", { id }); },
  },
  catalog: {
    async add(input) { await act("catalog.add", input); },
    async update(id, input) { await act("catalog.update", { id, ...input }); },
    async setActive(id, active) { await act("catalog.setActive", { id, active }); },
  },
  customers: {
    async erase(phone) { await act("customers.erase", { phone }); },
  },
  expenses: {
    async add(input) { await act("expenses.add", input); },
    async remove(id) { await act("expenses.remove", { id }); },
  },
};

export const remoteRole = {
  subscribe: remoteSource.subscribe,
  getSnapshot: (): Role | null | undefined => role,
};
