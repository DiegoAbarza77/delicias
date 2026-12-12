"use client";
import { Banknote, Hourglass, Scale, Trash2, TrendingDown, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/Shell";
import { btnPrimary, inputCls, run } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { computeAccounts } from "@/lib/domain";
import { money } from "@/lib/format";

export default function CuentasPage() {
  const s = useData();
  const a = computeAccounts(s);
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const tiles: { label: string; value: number; tone: string; bg: string; icon: LucideIcon }[] = [
    { label: "Cobrado (señas + entregas)", value: a.collected, tone: "text-emerald-700", bg: "bg-emerald-50", icon: Banknote },
    { label: "Pendiente por cobrar", value: a.pending, tone: "text-amber-700", bg: "bg-amber-50", icon: Hourglass },
    { label: "Gastos registrados", value: a.spent, tone: "text-red-700", bg: "bg-red-50", icon: TrendingDown },
    { label: "Balance neto", value: a.net, tone: a.net >= 0 ? "text-emerald-700" : "text-red-700", bg: a.net >= 0 ? "bg-emerald-50" : "bg-red-50", icon: Scale },
  ];

  return (
    <Shell allow={["attendance"]}>
      <h1 className="text-2xl font-extrabold text-brand-800">Mis cuentas</h1>
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className={`animate-rise rounded-3xl border border-white p-4 shadow-sm shadow-brand-900/5 ${t.bg}`}>
            <t.icon size={18} className={`mb-1 ${t.tone}`} aria-hidden="true" />
            <p className="text-xs text-neutral-600">{t.label}</p>
            <p className={`text-xl font-extrabold ${t.tone}`}>{money(t.value)}</p>
          </div>
        ))}
      </div>

      <form className="flex gap-2" onSubmit={async (e) => {
        e.preventDefault();
        const ok = await run(() => data.expenses.add({ description: desc, amount: Number(amount.replace(/\D/g, "")) }).then(() => true), "Gasto registrado");
        if (ok) { setDesc(""); setAmount(""); }
      }}>
        <input className={inputCls} placeholder="Gasto (ej. gas)" value={desc} maxLength={120} onChange={(e) => setDesc(e.target.value)} aria-label="Descripción del gasto" />
        <input className={`${inputCls} max-w-32`} placeholder="Monto" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Monto" />
        <button className={btnPrimary}>Anotar</button>
      </form>

      <ul className="space-y-1">
        {[...s.expenses].reverse().map((e) => (
          <li key={e.id} className="flex items-center justify-between rounded-xl border bg-white px-3 py-2 text-sm transition-colors hover:bg-brand-50/50">
            <span>{e.expense_date} · {e.description}</span>
            <span className="flex items-center gap-2 font-semibold">{money(e.amount)}
              <button aria-label="Quitar gasto" className="rounded-full p-1 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 active:scale-90" onClick={() => run(() => data.expenses.remove(e.id))}><Trash2 size={16} /></button>
            </span>
          </li>
        ))}
      </ul>
    </Shell>
  );
}
