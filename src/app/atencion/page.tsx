"use client";
import { AlertTriangle, Banknote, CalendarClock, Download, PackageCheck, Pencil, Plus, Search, Send, Store, Trash2, Truck, X, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { OrderForm } from "@/components/OrderForm";
import { OrderNotes } from "@/components/OrderNotes";
import { Shell } from "@/components/Shell";
import { Empty, ImageThumb, Modal, StatusBadge, StatusProgress, btnGhost, btnPrimary, run } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { balanceOf, bucketOf, byDelivery, type Bucket } from "@/lib/domain";
import { fmtDateTime, money, waLink } from "@/lib/format";
import { confirmMsg, readyMsg } from "@/lib/messages";
import type { Order } from "@/lib/types";

type Tab = "today" | "tomorrow" | "week" | "done";
const TABS: { id: Tab; label: string }[] = [
  { id: "today", label: "Hoy" },
  { id: "tomorrow", label: "Mañana" },
  { id: "week", label: "Semana" },
  { id: "done", label: "Entregados" },
];

function OrderCard({ o, onEdit }: { o: Order; onEdit: () => void }) {
  const { notes } = useData();
  const [confirmDel, setConfirmDel] = useState(false);
  const unread = notes.filter((n) => n.order_id === o.id && n.author_role === "chef" && !n.is_read).length;
  const wa = (text: string) => waLink(o.customer_phone, text);
  const confirmLink = wa(confirmMsg(o));
  const readyLink = wa(readyMsg(o));

  return (
    <article className={`animate-rise space-y-3 rounded-3xl border border-brand-100 bg-white p-4 shadow-sm shadow-brand-900/5 transition-shadow hover:shadow-lg hover:shadow-brand-900/10 ${o.status === "ready" ? "ring-2 ring-emerald-300/70" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-lg bg-brand-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wide text-brand-600">#{o.id.slice(0, 6).toUpperCase()}</span>
        <StatusBadge status={o.status} />
      </div>
      <StatusProgress status={o.status} />
      {unread > 0 && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
          <AlertTriangle size={16} /> Cocina tiene {unread} duda{unread > 1 ? "s" : ""} sin leer
        </div>
      )}
      <div className="flex gap-3">
        {o.reference_image_url && <ImageThumb src={o.reference_image_url} alt="Foto de referencia" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base font-bold leading-tight text-brand-800">{o.product_title}</h3>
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
      <div className="flex items-center justify-between rounded-2xl bg-brand-50 px-3 py-2.5 text-sm">
        <span>Total {money(o.total_price + o.delivery_fee)} · Seña {money(o.deposit_paid)}</span>
        <strong className={`text-base ${balanceOf(o) > 0 ? "text-amber-700" : "text-emerald-700"}`}>Saldo {money(balanceOf(o))}</strong>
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
            <button className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 font-semibold text-white transition hover:bg-red-700 active:scale-[0.97]" onClick={() => run(() => data.orders.remove(o.id), "Pedido eliminado")}>Eliminar</button>
          </div>
        </Modal>
      )}
    </article>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: LucideIcon; label: string; value: string; tone: string }) {
  return (
    <div className="rounded-2xl border border-brand-100 bg-white p-3 shadow-sm shadow-brand-900/5">
      <span className={`mb-1.5 grid size-8 place-items-center rounded-xl ${tone}`}><Icon size={16} aria-hidden="true" /></span>
      <p className="text-lg font-extrabold leading-tight text-brand-800">{value}</p>
      <p className="text-[11px] leading-tight text-neutral-500">{label}</p>
    </div>
  );
}

export default function AtencionPage() {
  const s = useData();
  const [tab, setTab] = useState<Tab>("today");
  const [form, setForm] = useState<{ order?: Order } | null>(null);
  const [q, setQ] = useState("");

  const visible = (b: Bucket) => (tab === "week" ? b === "week" || b === "later" : b === tab);
  const needle = q.trim().toLowerCase();
  const matches = (o: Order) => !needle || [o.customer_name, o.product_title, o.customer_phone, o.id.slice(0, 6)].some((t) => t.toLowerCase().includes(needle));
  const list = s.orders
    .filter((o) => (tab === "done" ? o.status === "delivered" : o.status !== "delivered" && visible(bucketOf(o.delivery_at))))
    .filter(matches)
    .sort(tab === "done" ? (a, b) => byDelivery(b, a) : byDelivery);
  const open = s.orders.filter((o) => o.status !== "delivered");
  const todayCount = open.filter((o) => bucketOf(o.delivery_at) === "today").length;
  const readyCount = open.filter((o) => o.status === "ready").length;
  const toCollect = open.reduce((sum, o) => sum + balanceOf(o), 0);
  const count = (t: Tab) =>
    s.orders.filter((o) => (t === "done" ? o.status === "delivered" : o.status !== "delivered" && (t === "week" ? ["week", "later"] : [t]).includes(bucketOf(o.delivery_at)))).length;
  const pendingShop = s.shopping.filter((i) => i.status === "pending");

  return (
    <Shell allow={["attendance"]}>
      {pendingShop.length > 0 && (
        <a href="/compras" className="block animate-rise rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-900 transition hover:bg-amber-200 active:scale-[0.99]">
          🛒 {pendingShop.length} faltante{pendingShop.length > 1 ? "s" : ""} por comprar
          {pendingShop.some((i) => i.urgency === "urgent") && " (hay urgentes)"}
        </a>
      )}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-brand-800">Pedidos</h1>
        <button className={btnPrimary} onClick={() => setForm({})}><Plus size={18} /> Nuevo</button>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <Stat icon={CalendarClock} label="Entregas de hoy" value={String(todayCount)} tone="bg-brand-100 text-brand-700" />
        <Stat icon={PackageCheck} label="Listos para entregar" value={String(readyCount)} tone="bg-emerald-100 text-emerald-700" />
        <Stat icon={Banknote} label="Saldo por cobrar" value={money(toCollect)} tone="bg-amber-100 text-amber-700" />
      </div>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por cliente, producto o código…" aria-label="Buscar pedidos"
          className="w-full rounded-2xl border border-brand-100 bg-white py-3 pl-10 pr-10 text-base shadow-sm transition placeholder:text-neutral-400 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden" />
        {q && <button onClick={() => setQ("")} aria-label="Limpiar búsqueda" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-neutral-500 hover:bg-brand-50"><X size={16} /></button>}
      </div>
      <div role="tablist" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex-1 shrink-0 whitespace-nowrap rounded-full border px-2 py-2 text-[13px] font-semibold transition-all active:scale-95 ${tab === t.id ? "border-brand-600 bg-brand-600 text-white shadow-md shadow-brand-700/25" : "border-brand-100 bg-white text-neutral-600 hover:border-brand-300"}`}>
            {t.label} <span className={`ml-1 rounded-full px-1.5 text-[11px] ${tab === t.id ? "bg-white/20 text-white" : "bg-brand-50 text-brand-600"}`}>{count(t.id)}</span>
          </button>
        ))}
      </div>
      {list.length === 0 ? <Empty>{needle ? "Ningún pedido coincide con la búsqueda." : "No hay pedidos en esta vista."}</Empty> : list.map((o) => <OrderCard key={o.id} o={o} onEdit={() => setForm({ order: o })} />)}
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
