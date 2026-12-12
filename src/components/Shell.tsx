"use client";
import { CakeSlice, ChefHat, LogOut, ShoppingBasket, Wallet, BookOpen, ClipboardList } from "lucide-react";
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
];

export function Shell({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const role = useRole();
  const router = useRouter();
  const path = usePathname();
  const { ready } = useData();

  useEffect(() => {
    if (role === null) router.replace("/");
    else if (role && !allow.includes(role)) router.replace(role === "chef" ? "/cocina" : "/atencion");
  }, [role, allow, router]);

  if (!role || !allow.includes(role) || !ready) return (
    <div className="mx-auto max-w-3xl space-y-4 p-4" role="status" aria-label="Cargando">
      <Skeleton className="h-12" />
      <Skeleton className="h-10" />
      <Skeleton className="h-44" />
      <Skeleton className="h-44" />
    </div>
  );

  const items = NAV.filter((n) => n.roles.includes(role));
  return (
    <div className="mx-auto min-h-dvh max-w-3xl pb-24">
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-pink-100 bg-white/85 px-4 py-3 shadow-sm backdrop-blur-md">
        <div className="flex items-center gap-2 font-bold text-pink-700">
          <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-pink-500 to-rose-600 text-white shadow-sm"><CakeSlice size={18} /></span> Delicias PiliPili
          {mode === "demo"
            ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">DEMO</span>
            : <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">NEGOCIO</span>}
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="rounded-full bg-pink-100 px-2.5 py-1 font-semibold text-pink-800">{role === "chef" ? "Cocina" : "Atención"}</span>
          <button aria-label="Salir" className="rounded-full p-2 text-neutral-600 transition hover:bg-pink-50 hover:text-pink-700 active:scale-90"
            onClick={() => void signOut()}><LogOut size={18} /></button>
        </div>
      </header>
      <main key={path} className="animate-rise space-y-4 p-4">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-pink-100 bg-white/90 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(0,0,0,0.04)] backdrop-blur-md">
        <ul className="mx-auto flex max-w-3xl">
          {items.map(({ href, label, icon: Icon }) => (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={path === href ? "page" : undefined}
                className={`group relative flex flex-col items-center gap-0.5 py-2 text-xs font-medium transition-colors ${path === href ? "text-pink-700" : "text-neutral-500 hover:text-pink-600"}`}>
                <span className={`rounded-full px-4 py-1 transition-all ${path === href ? "bg-pink-100" : "group-active:scale-90"}`}><Icon size={22} /></span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <Toaster />
    </div>
  );
}
