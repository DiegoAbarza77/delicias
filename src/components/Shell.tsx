"use client";
import { BookOpen, Bell, Users, CakeSlice, ChefHat, ClipboardList, LogOut, ShoppingBasket, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { mode, signOut, useData, useRole } from "@/lib/data";
import type { Role } from "@/lib/types";
import { Skeleton, Toaster } from "./ui";

const NAV: { href: string; label: string; icon: typeof CakeSlice; roles: Role[] }[] = [
  { href: "/atencion", label: "Pedidos", icon: ClipboardList, roles: ["attendance"] },
  { href: "/cocina", label: "Cocina", icon: ChefHat, roles: ["chef"] },
  { href: "/compras", label: "Compras", icon: ShoppingBasket, roles: ["attendance", "chef"] },
  { href: "/cuentas", label: "Cuentas", icon: Wallet, roles: ["attendance"] },
  { href: "/catalogo", label: "Catálogo", icon: BookOpen, roles: ["attendance"] },
  { href: "/clientes", label: "Clientes", icon: Users, roles: ["attendance"] },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 20 ? "Buenas tardes" : "Buenas noches";
};

export function Shell({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const role = useRole();
  const router = useRouter();
  const path = usePathname();
  const { ready, notes, orders } = useData();

  useEffect(() => {
    if (role === null) router.replace("/");
    else if (role && !allow.includes(role)) router.replace(role === "chef" ? "/cocina" : "/atencion");
  }, [role, allow, router]);

  if (!role || !allow.includes(role) || !ready) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-4" role="status" aria-label="Cargando">
        <Skeleton className="h-14" />
        <Skeleton className="h-11" />
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
      </div>
    );
  }

  const items = NAV.filter((n) => n.roles.includes(role));
  const home = role === "chef" ? "/cocina" : "/atencion";
  // Avisos: Atención ve las dudas de Cocina sin leer; Cocina ve pedidos modificados y mensajes de Atención sin leer.
  const alerts =
    role === "chef"
      ? orders.filter((o) => o.modified_since_chef_seen).length + notes.filter((n) => n.author_role === "attendance" && !n.is_read).length
      : notes.filter((n) => n.author_role === "chef" && !n.is_read).length;

  return (
    <div className="mx-auto min-h-dvh max-w-3xl pb-28">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-brand-100 bg-cream/85 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-700/25">
            <CakeSlice size={20} />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="flex items-center gap-1.5 text-xs text-neutral-500">
              {greeting()}
              {mode === "demo"
                ? <span className="rounded-full bg-amber-100 px-1.5 py-px text-[10px] font-bold text-amber-800">DEMO</span>
                : <span className="rounded-full bg-emerald-100 px-1.5 py-px text-[10px] font-bold text-emerald-800">NEGOCIO</span>}
            </p>
            <p className="truncate text-base font-extrabold text-brand-800">Delicias PiliPili</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 text-sm">
          <span className="rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">{role === "chef" ? "Cocina" : "Atención"}</span>
          <button aria-label={alerts > 0 ? `Notificaciones (${alerts})` : "Notificaciones"} onClick={() => router.push(home)}
            className="relative rounded-full border border-brand-100 bg-white p-2 text-brand-700 shadow-sm transition hover:bg-brand-50 active:scale-90">
            <Bell size={18} />
            {alerts > 0 && (
              <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[11px] font-bold leading-5 text-white ring-2 ring-cream">{alerts}</span>
            )}
          </button>
          <button aria-label="Salir" className="rounded-full border border-brand-100 bg-white p-2 text-neutral-600 shadow-sm transition hover:bg-brand-50 hover:text-brand-700 active:scale-90"
            onClick={() => void signOut()}><LogOut size={18} /></button>
        </div>
      </header>
      <main key={path} className="animate-rise space-y-4 p-4">{children}</main>
      <nav className="fixed inset-x-3 bottom-3 z-30 mx-auto max-w-md rounded-3xl border border-brand-100 bg-white/95 p-1.5 shadow-xl shadow-brand-900/10 backdrop-blur-md" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="flex gap-1">
          {items.map(({ href, label, icon: Icon }) => {
            const active = path === href;
            return (
              <li key={href} className="flex-1">
                <Link href={href} aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-semibold transition-all active:scale-95 ${active ? "bg-brand-600 text-white shadow-md shadow-brand-700/30" : "text-neutral-500 hover:bg-brand-50 hover:text-brand-700"}`}>
                  <Icon size={20} /> {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <Toaster />
    </div>
  );
}
