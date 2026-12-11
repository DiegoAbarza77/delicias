"use client";
import { X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { firstError } from "@/lib/schemas";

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
/** Ejecuta una acción y muestra el error amigable si falla. */
export async function run<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    if (okMsg) toast(okMsg);
    return r;
  } catch (e) {
    toast(firstError(e), "err");
  }
}
export function Toaster() {
  const list = useSyncExternalStore((l) => (ls.add(l), () => ls.delete(l)), () => toasts, () => []);
  return (
    <div className="fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`rounded-xl px-4 py-2 text-sm font-medium text-white shadow-lg ${t.kind === "ok" ? "bg-emerald-600" : "bg-red-600"}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-4 shadow-xl sm:rounded-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Cerrar" className="rounded-full p-2 hover:bg-neutral-100"><X size={20} /></button>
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
      <button onClick={() => setOpen(true)} aria-label={`Ampliar ${alt}`} className={`${size} shrink-0 overflow-hidden rounded-xl border bg-neutral-100`}>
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

export const inputCls = "w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-base focus:border-pink-500 focus:outline-none focus:ring-2 focus:ring-pink-200";
export const btnPrimary = "inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-4 py-2.5 font-semibold text-white active:bg-pink-700 disabled:opacity-50";
export const btnGhost = "inline-flex items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 font-medium active:bg-neutral-100 disabled:opacity-50";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-neutral-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed p-6 text-center text-neutral-500">{children}</p>;
}
