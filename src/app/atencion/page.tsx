"use client";
import { AlertTriangle, Download, Pencil, Plus, Send, Trash2, Truck, Store } from "lucide-react";
import { useState } from "react";
import { OrderForm } from "@/components/OrderForm";
import { OrderNotes } from "@/components/OrderNotes";
import { Shell } from "@/components/Shell";
import { Empty, ImageThumb, Modal, btnGhost, btnPrimary, run } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { STATUS_LABEL, balanceOf, bucketOf, byDelivery, type Bucket } from "@/lib/domain";
import { fmtDateTime, money, waLink } from "@/lib/format";
import type { Order } from "@/lib/types";

type Tab = "today" | "tomorrow" | "week" | "done";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "tomorrow", label: "Mañana" },
  { id: "week", label: "Semana" },
  { id: "done", label: "Entregados" },
];

function confirmMsg(o: Order) {
  return `Hola ${o.customer_name}! Confirmamos tu pedido: ${o.product_title}${o.portions ? ` (${o.portions})` : ""}.\nEntrega: ${fmtDateTime(o.delivery_at)} (${o.delivery_type === "delivery" ? "delivery" : "retiro"}).\nSeña recibida: ${money(o.deposit_paid)}. Saldo a pagar: ${money(balanceOf(o))}.\nGracias! 🎂`;
}
function readyMsg(o: Order) {
  return `Hola ${o.customer_name}! Tu pedido (${o.product_title}) ya está listo 🎉\nSaldo a pagar al ${o.delivery_type === "delivery" ? "recibirlo" : "retirar"}: ${money(balanceOf(o))}.`;
}

function OrderCard({ o, onEdit }: { o: Order; onEdit: () => void }) {
  const { notes } = useData();
  const [confirmDel, setConfirmDel] = useState(false);
  const unread = notes.filter((n) => n.order_id === o.id && n.author_role === "chef" && !n.is_read).length;
  const wa = (text: string) => waLink(o.customer_phone, text);
  const confirmLink = wa(confirmMsg(o));
  const readyLink = wa(readyMsg(o));

  return (
    <article className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
      {unread > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
          <AlertTriangle size={16} /> Cocina tiene {unread} duda{unread > 1 ? "s" : ""} sin leer
        </div>
      )}
      <div className="flex gap-3">
        {o.reference_image_url && <ImageThumb src={o.reference_image_url} alt="Foto de referencia" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-bold leading-tight">{o.product_title}</h3>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${o.status === "ready" ? "bg-emerald-100 text-emerald-800" : o.status === "delivered" ? "bg-neutral-200 text-neutral-700" : "bg-pink-100 text-pink-800"}`}>{STATUS_LABEL[o.status]}</span>
          </div>
          <p className="text-sm text-neutral-700">{o.customer_name} · {o.customer_phone}</p>
          <p className="flex items-center gap-1 text-sm text-neutral-700">
            {o.delivery_type === "delivery" ? <Truck size={14} /> : <Store size={14} />} {fmtDateTime(o.delivery_at)}
          </p>
          {o.delivery_address && <p className="text-sm text-neutral-600">📍 {o.delivery_address}</p>}
        </div>
      </div>
      <div className="text-sm text-neutral-700">
        {[o.portions, o.flavor_details].filter(Boolean).join(" · ")}
        {o.description && <p className="mt-1 whitespace-pre-line"><span className="font-semibold">Descripción:</span> {o.description}</p>}
        {o.dedication_text && <p>✍️ “{o.dedication_text}”</p>}
        {o.allergies_notes && <p className="font-semibold text-red-700">⚠ {o.allergies_notes}</p>}
        {o.observations && <p className="mt-1 whitespace-pre-line text-neutral-600"><span className="font-semibold">Observaciones:</span> {o.observations}</p>}
      </div>
      <div className="flex items-center justify-between rounded-xl bg-neutral-50 px-3 py-2 text-sm">
        <span>Total {money(o.total_price + o.delivery_fee)} · Seña {money(o.deposit_paid)}</span>
        <strong className={balanceOf(o) > 0 ? "text-pink-700" : "text-emerald-700"}>Saldo {money(balanceOf(o))}</strong>
      </div>

      {o.finished_image_url && (
        <div className="flex items-center gap-3">
          <ImageThumb src={o.finished_image_url} alt="Pastel terminado" />
          <a href={o.finished_image_url} download={`pedido-${o.id.slice(0, 6)}.jpg`} className={btnGhost}><Download size={16} /> Descargar foto</a>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {o.status !== "delivered" && confirmLink && (
          <a href={confirmLink} target="_blank" rel="noopener noreferrer" className={btnGhost}><Send size={16} /> Confirmar por WhatsApp</a>
        )}
        {o.status === "ready" && readyLink && (
          <a href={readyLink} target="_blank" rel="noopener noreferrer" className={btnPrimary}><Send size={16} /> Avisar: está listo</a>
        )}
        {o.status === "ready" && (
          <button className={btnPrimary} onClick={() => run(() => data.orders.markDelivered(o.id), "Entregado y cobrado")}>Entregado ✔ cobré saldo</button>
        )}
        {o.status !== "delivered" && <button className={btnGhost} onClick={onEdit}><Pencil size={16} /> Editar</button>}
        <button className={`${btnGhost} text-red-700`} onClick={() => setConfirmDel(true)} aria-label="Eliminar pedido"><Trash2 size={16} /></button>
      </div>
      <OrderNotes orderId={o.id} notes={notes} me="attendance" />

      {confirmDel && (
        <Modal title="¿Eliminar pedido?" onClose={() => setConfirmDel(false)}>
          <p className="mb-4 text-sm">Se borrará “{o.product_title}” de {o.customer_name} junto con sus notas. No se puede deshacer.</p>
          <div className="flex gap-2">
            <button className={`${btnGhost} flex-1`} onClick={() => setConfirmDel(false)}>Cancelar</button>
            <button className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 font-semibold text-white" onClick={() => run(() => data.orders.remove(o.id), "Pedido eliminado")}>Eliminar</button>
          </div>
        </Modal>
      )}
    </article>
  );
}

export default function AtencionPage() {
  const s = useData();
  const [tab, setTab] = useState<Tab>("today");
  const [form, setForm] = useState<{ order?: Order } | null>(null);

  const visible = (b: Bucket) => (tab === "week" ? b === "week" || b === "later" : b === tab);
  const list = s.orders
    .filter((o) => (tab === "done" ? o.status === "delivered" : o.status !== "delivered" && visible(bucketOf(o.delivery_at))))
    .sort(tab === "done" ? (a, b) => byDelivery(b, a) : byDelivery);
  const count = (t: Tab) =>
    s.orders.filter((o) => (t === "done" ? o.status === "delivered" : o.status !== "delivered" && (t === "week" ? ["week", "later"] : [t]).includes(bucketOf(o.delivery_at)))).length;
  const pendingShop = s.shopping.filter((i) => i.status === "pending");

  return (
    <Shell allow={["attendance"]}>
      {pendingShop.length > 0 && (
        <a href="/compras" className="block rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900">
          🛒 {pendingShop.length} faltante{pendingShop.length > 1 ? "s" : ""} por comprar
          {pendingShop.some((i) => i.urgency === "urgent") && " (hay urgentes)"}
        </a>
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold">Pedidos</h1>
        <button className={btnPrimary} onClick={() => setForm({})}><Plus size={18} /> Nuevo</button>
      </div>
      <div role="tablist" className="flex gap-1 rounded-xl bg-neutral-200 p-1">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex-1 whitespace-nowrap rounded-lg px-1 py-2 text-[13px] font-semibold ${tab === t.id ? "bg-white shadow" : "text-neutral-600"}`}>
            {t.label} <span className="text-xs text-neutral-500">{count(t.id)}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? <Empty>No hay pedidos en esta vista.</Empty> : list.map((o) => <OrderCard key={o.id} o={o} onEdit={() => setForm({ order: o })} />)}
      {form && (
        <OrderForm
          order={form.order}
          catalog={s.catalog}
          onClose={() => setForm(null)}
          // Al guardar, se muestra la pestaña donde quedó el pedido (si no, parece que no se guardó)
          onSaved={(iso) => {
            const b = bucketOf(iso);
            setTab(b === "today" ? "today" : b === "tomorrow" ? "tomorrow" : "week");
          }}
        />
      )}
    </Shell>
  );
}
