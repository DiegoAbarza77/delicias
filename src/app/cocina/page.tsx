"use client";
import { Camera, Check, Plus } from "lucide-react";
import { useState } from "react";
import { OrderNotes } from "@/components/OrderNotes";
import { Shell } from "@/components/Shell";
import { ShoppingModal } from "@/components/ShoppingModal";
import { Empty, ImageThumb, StatusBadge, StatusProgress, btnGhost, btnPrimary, run } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { NEXT_STATUS, STATUS_LABEL, bucketOf, byDelivery } from "@/lib/domain";
import { fmtDateTime } from "@/lib/format";
import { compressImage } from "@/lib/image";
import type { Order } from "@/lib/types";

// Vista de Cocina: NO muestra precios, señas ni datos de cobro.
function KitchenCard({ o }: { o: Order }) {
  const { notes } = useData();
  const next = NEXT_STATUS[o.status];
  return (
    <article className={`animate-rise space-y-3 rounded-3xl border-2 bg-white p-4 transition-shadow hover:shadow-lg hover:shadow-brand-900/10 ${o.modified_since_chef_seen ? "border-amber-400 shadow-md shadow-amber-200/60" : "border-brand-100 shadow-sm shadow-brand-900/5"}`}>
      <StatusProgress status={o.status} />
      {o.modified_since_chef_seen && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-100 px-3 py-2 text-amber-900">
          <span className="font-bold">⚠ Pedido modificado — revisar</span>
          <button className="rounded-lg bg-amber-500 px-3 py-1.5 text-sm font-bold text-white transition hover:bg-amber-600 active:scale-95" onClick={() => run(() => data.orders.acknowledgeModified(o.id))}>
            <Check size={14} className="mr-1 inline" />Entendido
          </button>
        </div>
      )}
      <div className="flex gap-3">
        {o.reference_image_url && <ImageThumb src={o.reference_image_url} alt="Foto de referencia" size="h-28 w-28" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-extrabold leading-tight text-brand-800">{o.product_title}</h3>
            <StatusBadge status={o.status} />
          </div>
          <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-1 text-sm font-bold text-brand-700">🕒 {fmtDateTime(o.delivery_at)}</p>
          <p className="text-sm text-neutral-600">{o.customer_name}</p>
        </div>
      </div>
      <dl className="space-y-1 text-base">
        {o.portions && <div><dt className="inline font-semibold">Tamaño: </dt><dd className="inline">{o.portions}</dd></div>}
        {o.flavor_details && <div><dt className="inline font-semibold">Sabor: </dt><dd className="inline">{o.flavor_details}</dd></div>}
        {o.dedication_text && <div><dt className="inline font-semibold">Texto: </dt><dd className="inline">“{o.dedication_text}”</dd></div>}
        {o.description && <div><dt className="font-semibold">Descripción:</dt><dd className="whitespace-pre-line">{o.description}</dd></div>}
      </dl>
      {o.allergies_notes && <p className="rounded-xl bg-red-100 px-3 py-2 font-bold text-red-800">⚠ ALERGIAS / NOTAS: {o.allergies_notes}</p>}
      {o.observations && <p className="whitespace-pre-line rounded-xl bg-amber-50 px-3 py-2 text-base"><span className="font-semibold">Observaciones: </span>{o.observations}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {next && (
          <button className={`${btnPrimary} flex-1 py-3 text-lg`} onClick={() => run(() => data.orders.setStatus(o.id, next))}>
            Pasar a: {STATUS_LABEL[next]}
          </button>
        )}
        {(o.status === "decorating" || o.status === "ready") && (
          <label className={`${btnGhost} cursor-pointer`}>
            <Camera size={18} /> {o.finished_image_url ? "Cambiar foto" : "Foto terminado"}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              await run(async () => data.orders.setFinishedImage(o.id, await compressImage(file)), "Foto guardada");
            }} />
          </label>
        )}
      </div>
      {o.finished_image_url && <ImageThumb src={o.finished_image_url} alt="Pastel terminado" size="h-20 w-20" />}
      <OrderNotes orderId={o.id} notes={notes} me="chef" />
    </article>
  );
}

export default function CocinaPage() {
  const s = useData();
  const [shop, setShop] = useState(false);
  const active = s.orders.filter((o) => o.status !== "delivered").sort(byDelivery);
  const groups = [
    { title: "Hoy", list: active.filter((o) => bucketOf(o.delivery_at) === "today") },
    { title: "Mañana", list: active.filter((o) => bucketOf(o.delivery_at) === "tomorrow") },
    { title: "Próximos", list: active.filter((o) => ["week", "later"].includes(bucketOf(o.delivery_at))) },
  ];

  return (
    <Shell allow={["chef"]}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-brand-800">Producción</h1>
        <button className={btnPrimary} onClick={() => setShop(true)}><Plus size={18} /> Falta comprar</button>
      </div>
      {active.length === 0 && <Empty>No hay pedidos en producción 🎉</Empty>}
      {groups.map((g) => g.list.length > 0 && (
        <section key={g.title} className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-neutral-500">{g.title} ({g.list.length})<span className="h-px flex-1 bg-brand-100" /></h2>
          {g.list.map((o) => <KitchenCard key={o.id} o={o} />)}
        </section>
      ))}
      {shop && <ShoppingModal orders={s.orders} onClose={() => setShop(false)} />}
    </Shell>
  );
}
