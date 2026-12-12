"use client";
import { CheckCircle2, CircleAlert, Inbox, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { firstError } from "@/lib/schemas";
import type { OrderStatus } from "@/lib/types";
import { STATUS_LABEL } from "@/lib/domain";

// ---- Toast simple (los diálogos del sistema se evitan a propósito) ----
type Toast = { id: number; msg: string; kind: "ok" | "err" };
let toasts: Toast[] = [];
const ls = new Set<() => void>();
export function toast(msg: string, kind: Toast["kind"] = "ok") {
  const t = { id: Date.now() + Math.random(), msg, kind };
  toasts = [...toasts, t];
  ls.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    ls.forEach((l) => l());
  }, 3500);
}
// Cuántas acciones hay en curso (alimenta la barra de progreso superior).
let inflight = 0;
const pl = new Set<() => void>();
const bump = (d: number) => { inflight += d; pl.forEach((l) => l()); };
/** Ejecuta una acción y muestra el error amigable si falla. */
export async function run<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
  bump(1);
  try {
    const r = await fn();
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    toast(firstError(e), "err");
  } finally {
    bump(-1);
  }
}
export function Toaster() {
  const list = useSyncExternalStore((l) => (ls.add(l), () => ls.delete(l)), () => toasts, () => []);
  const busy = useSyncExternalStore((l) => (pl.add(l), () => pl.delete(l)), () => inflight > 0, () => false);
  return (
    <>
      {busy && (
        <div className="fixed inset-x-0 top-0 z-[70] h-1 overflow-hidden bg-brand-100" aria-hidden="true">
          <div className="h-full w-1/3 animate-progress rounded-full bg-brand-600" />
        </div>
      )}
      <div className="pointer-events-none fixed inset-x-0 bottom-28 z-[60] flex flex-col items-center gap-2 px-4" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`flex animate-toast items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-medium text-white shadow-xl ${t.kind === "ok" ? "bg-emerald-600" : "bg-red-600"}`}>
            {t.kind === "ok" ? <CheckCircle2 size={18} /> : <CircleAlert size={18} />}
            {t.msg}
          </div>
        ))}
      </div>
    </>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // el fondo no se desplaza mientras el diálogo está abierto
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg animate-rise overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 transition hover:bg-neutral-100 active:scale-90"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ImageThumb({ src, alt, size = "h-24 w-24" }: { src: string; alt: string; size?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Ampliar ${alt}`} className={`${size} shrink-0 overflow-hidden rounded-xl border bg-neutral-100 transition hover:shadow-md active:scale-95`}>
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(false)}>
          <button className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white" aria-label="Cerrar"><X /></button>
          <img src={src} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
    </>
  );
}

export const inputCls = "w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-base transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";
export const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 px-4 py-2.5 font-semibold text-white shadow-sm shadow-brand-600/30 transition hover:shadow-md hover:shadow-brand-600/30 hover:brightness-105 active:scale-[0.97] active:brightness-95 disabled:pointer-events-none disabled:opacity-50";
export const btnGhost = "inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 font-medium shadow-sm transition hover:border-brand-300 hover:bg-brand-50 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-neutral-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="flex animate-fade-in flex-col items-center gap-2 rounded-2xl border border-dashed border-brand-200 bg-white/60 p-8 text-center text-neutral-500">
      <Inbox size={28} className="text-brand-300" />
      <p>{children}</p>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-neutral-200/70 ${className}`} />;
}

// ---- Estado del pedido: insignia con color + indicador de avance ----
const STATUS_TONE: Record<OrderStatus, string> = {
  new: "bg-sky-100 text-sky-800",
  preparing: "bg-amber-100 text-amber-800",
  decorating: "bg-violet-100 text-violet-800",
  ready: "bg-emerald-100 text-emerald-800",
  delivered: "bg-neutral-200 text-neutral-700",
};
export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}

const STEPS: OrderStatus[] = ["new", "preparing", "decorating", "ready", "delivered"];
/** Barra de 5 pasos (decorativa: el estado en texto ya lo da la insignia). */
export function StatusProgress({ status }: { status: OrderStatus }) {
  const at = STEPS.indexOf(status);
  return (
    <div className="flex gap-1" aria-hidden="true">
      {STEPS.map((s, i) => (
        <span key={s} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i <= at ? (status === "ready" || status === "delivered" ? "bg-emerald-500" : "bg-amber-500") : "bg-neutral-200"}`} />
      ))}
    </div>
  );
}
