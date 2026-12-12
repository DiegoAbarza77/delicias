"use client";
import { CakeSlice, ChefHat, ClipboardList, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { btnPrimary, inputCls } from "@/components/ui";
import { setDemoRole, setMode, useRole } from "@/lib/data";
import type { Role } from "@/lib/types";

const pageOf = (r: Role) => (r === "chef" ? "/cocina" : "/atencion");

export default function Home() {
  const router = useRouter();
  const role = useRole();
  const [loginRole, setLoginRole] = useState<Role>("attendance");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (role) router.replace(pageOf(role));
  }, [role, router]);

  // Cambiar de modo recarga la página: así nunca se mezclan datos de demo con datos reales.
  const enterDemo = (r: Role) => {
    setMode("demo");
    setDemoRole(r);
    window.location.assign(pageOf(r));
  };

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: loginRole, pin }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; role?: Role };
      if (!res.ok || !body.role) {
        setError(body.error ?? "No se pudo ingresar");
        setPin("");
        return;
      }
      setMode("business");
      window.location.assign(pageOf(body.role));
    } catch {
      setError("Sin conexión con el servidor");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md animate-rise flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <span className="mx-auto grid size-20 place-items-center rounded-3xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-500/30"><CakeSlice size={44} /></span>
        <h1 className="mt-2 text-3xl font-extrabold text-brand-700">Delicias PiliPili</h1>
        <p className="text-neutral-600">Pedidos y cocina, en sincronía.</p>
      </div>

      <section className="space-y-3 rounded-2xl border border-brand-100 bg-white p-5 shadow-sm" aria-label="Modo Negocio">
        <h2 className="flex items-center gap-2 font-bold"><Lock size={18} /> Modo Negocio</h2>
        <form onSubmit={login} className="space-y-3">
          <div role="radiogroup" aria-label="Rol" className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-200 p-1">
            {(["attendance", "chef"] as const).map((r) => (
              <button type="button" key={r} role="radio" aria-checked={loginRole === r} onClick={() => setLoginRole(r)}
                className={`rounded-lg py-2 text-sm font-semibold transition-all active:scale-95 ${loginRole === r ? "bg-white text-brand-700 shadow" : "text-neutral-600"}`}>
                {r === "chef" ? "Cocina" : "Atención"}
              </button>
            ))}
          </div>
          <label className="block text-sm font-medium text-neutral-700">
            <span className="mb-1 block">PIN</span>
            <input className={inputCls} type="password" inputMode="numeric" autoComplete="off" maxLength={12}
              value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </label>
          <p role="alert" aria-live="polite" className={`text-sm font-medium text-red-700 ${error ? "" : "hidden"}`}>{error}</p>
          <button className={`${btnPrimary} w-full`} disabled={busy || pin.length < 6}>Ingresar</button>
        </form>
      </section>

      <section className="space-y-3 rounded-2xl border border-brand-100 bg-white p-5 shadow-sm">
        <h2 className="font-bold">Probar Modo Demo</h2>
        <p className="text-sm text-neutral-600">Datos de ejemplo guardados solo en este navegador. No toca datos reales.</p>
        <button onClick={() => enterDemo("attendance")} className="flex w-full items-center gap-3 rounded-xl bg-gradient-to-b from-brand-500 to-brand-700 p-4 text-left font-semibold text-white shadow-sm transition hover:brightness-105 active:scale-[0.98]">
          <ClipboardList /> Entrar como Atención
        </button>
        <button onClick={() => enterDemo("chef")} className="flex w-full items-center gap-3 rounded-xl bg-brand-900 p-4 text-left font-semibold text-white shadow-sm transition hover:bg-brand-800 active:scale-[0.98]">
          <ChefHat /> Entrar como Cocina
        </button>
      </section>

      <p className="text-center text-xs text-neutral-500">
        <Link href="/privacidad" className="underline underline-offset-2 hover:text-brand-700">Aviso de privacidad</Link>
      </p>
    </main>
  );
}
