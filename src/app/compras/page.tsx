"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/Shell";
import { ShoppingModal } from "@/components/ShoppingModal";
import { Empty, Modal, btnGhost, btnPrimary, inputCls, run } from "@/components/ui";
import { data, useData, useRole } from "@/lib/data";
import { money } from "@/lib/format";
import type { ShoppingItem } from "@/lib/types";

export default function ComprasPage() {
  const s = useData();
  const role = useRole();
  const [add, setAdd] = useState(false);
  const [buying, setBuying] = useState<ShoppingItem | null>(null);
  const [cost, setCost] = useState("");
  const isAtt = role === "attendance";

  const pending = s.shopping.filter((i) => i.status === "pending").sort((a, b) => (a.urgency === b.urgency ? 0 : a.urgency === "urgent" ? -1 : 1));
  const bought = s.shopping.filter((i) => i.status === "bought").slice(-10).reverse();
  const orderName = (id: string | null) => s.orders.find((o) => o.id === id)?.customer_name;

  return (
    <Shell allow={["attendance", "chef"]}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-brand-800">Lista de compras</h1>
        <button className={btnPrimary} onClick={() => setAdd(true)}><Plus size={18} /> Agregar</button>
      </div>
      {pending.length === 0 ? <Empty>Nada pendiente por comprar.</Empty> : (
        <ul className="space-y-2">
          {pending.map((i) => (
            <li key={i.id} className="flex animate-rise items-center gap-3 rounded-2xl border border-brand-100 bg-white p-3.5 shadow-sm shadow-brand-900/5">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{i.item_name} <span className="font-normal text-neutral-600">· {i.quantity}</span></p>
                <p className="text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-semibold ${i.urgency === "urgent" ? "bg-red-100 text-red-800" : "bg-sky-100 text-sky-800"}`}>{i.urgency === "urgent" ? "Urgente hoy" : "Esta semana"}</span>
                  {orderName(i.related_order_id) && <span className="ml-2 text-neutral-500">Pedido de {orderName(i.related_order_id)}</span>}
                </p>
              </div>
              {isAtt && <button className={btnGhost} onClick={() => { setBuying(i); setCost(""); }}>Comprado</button>}
              <button aria-label="Quitar" className="rounded-full p-2 text-neutral-500 transition hover:bg-red-50 hover:text-red-600 active:scale-90" onClick={() => run(() => data.shopping.remove(i.id))}><Trash2 size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      {bought.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-bold uppercase text-neutral-500">Comprado recientemente</h2>
          <ul className="space-y-1 text-sm text-neutral-600">
            {bought.map((i) => <li key={i.id}>✔ {i.item_name} · {i.quantity}{i.cost ? ` · ${money(i.cost)}` : ""}</li>)}
          </ul>
        </section>
      )}
      {add && <ShoppingModal orders={s.orders} onClose={() => setAdd(false)} />}
      {buying && (
        <Modal title={`Comprado: ${buying.item_name}`} onClose={() => setBuying(null)}>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            const n = cost.trim() === "" ? null : Number(cost.replace(/\D/g, ""));
            const ok = await run(() => data.shopping.markBought(buying.id, n).then(() => true), "Marcado como comprado");
            if (ok) setBuying(null);
          }}>
            <label className="block text-sm font-medium">Monto gastado (opcional)
              <input className={`${inputCls} mt-1`} inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} autoFocus />
            </label>
            <button className={`${btnPrimary} w-full`}>Confirmar</button>
          </form>
        </Modal>
      )}
    </Shell>
  );
}
