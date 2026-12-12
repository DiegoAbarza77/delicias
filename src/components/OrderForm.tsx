"use client";
import { Camera, X } from "lucide-react";
import { useState } from "react";
import { data } from "@/lib/data";
import { fromLocalInput, money, toLocalInput } from "@/lib/format";
import { compressImage } from "@/lib/image";
import { firstError, orderSchema } from "@/lib/schemas";
import type { CatalogProduct, Order, OrderInput } from "@/lib/types";
import { Field, Modal, btnPrimary, inputCls, run, toast } from "./ui";

const num = (v: string) => (v.trim() === "" ? 0 : Number(v.replace(/\D/g, "")));

function defaultDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(12, 0, 0, 0);
  return toLocalInput(d.toISOString());
}

export function OrderForm({ order, catalog, onClose, onSaved }: { order?: Order; catalog: CatalogProduct[]; onClose: () => void; onSaved?: (deliveryAt: string) => void }) {
  const [f, setF] = useState({
    customer_name: order?.customer_name ?? "",
    customer_phone: order?.customer_phone ?? "",
    delivery_at: order ? toLocalInput(order.delivery_at) : defaultDate(),
    delivery_type: order?.delivery_type ?? "pickup",
    delivery_address: order?.delivery_address ?? "",
    delivery_fee: String(order?.delivery_fee ?? 0),
    product_title: order?.product_title ?? "",
    portions: order?.portions ?? "",
    flavor_details: order?.flavor_details ?? "",
    dedication_text: order?.dedication_text ?? "",
    allergies_notes: order?.allergies_notes ?? "",
    description: order?.description ?? "",
    observations: order?.observations ?? "",
    reference_image_url: order?.reference_image_url ?? (null as string | null),
    total_price: String(order?.total_price ?? ""),
    deposit_paid: String(order?.deposit_paid ?? 0),
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const total = num(f.total_price) + (f.delivery_type === "delivery" ? num(f.delivery_fee) : 0);
  const balance = Math.max(0, total - num(f.deposit_paid));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    let input: OrderInput;
    try {
      input = orderSchema.parse({
        ...f,
        delivery_at: Number.isNaN(Date.parse(f.delivery_at)) ? "" : fromLocalInput(f.delivery_at),
        delivery_address: f.delivery_type === "delivery" ? f.delivery_address : "",
        delivery_fee: f.delivery_type === "delivery" ? num(f.delivery_fee) : 0,
        total_price: num(f.total_price),
        deposit_paid: num(f.deposit_paid),
      }) as OrderInput;
    } catch (err) {
      toast(firstError(err), "err");
      return;
    }
    setBusy(true);
    const ok = await run(async () => {
      if (order) await data.orders.update(order.id, input);
      else await data.orders.create(input);
      return true;
    }, order ? "Pedido actualizado" : "Pedido creado");
    setBusy(false);
    if (ok) {
      onSaved?.(input.delivery_at);
      onClose();
    }
  }

  const active = catalog.filter((c) => c.is_active);
  return (
    <Modal title={order ? "Editar pedido" : "Nuevo pedido"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        {!order && active.length > 0 && (
          <Field label="Producto frecuente (autocompleta)">
            <select className={inputCls} defaultValue="" onChange={(e) => {
              const p = active.find((c) => c.id === e.target.value);
              if (p) setF((x) => ({ ...x, product_title: p.name, total_price: String(p.default_price), flavor_details: p.default_details ?? x.flavor_details }));
            }}>
              <option value="">— Pedido libre —</option>
              {active.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Producto / pedido"><input className={inputCls} maxLength={120} value={f.product_title} onChange={(e) => set("product_title", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cliente"><input className={inputCls} maxLength={80} value={f.customer_name} onChange={(e) => set("customer_name", e.target.value)} /></Field>
          <Field label="WhatsApp"><input className={inputCls} inputMode="tel" maxLength={20} value={f.customer_phone} onChange={(e) => set("customer_phone", e.target.value)} placeholder="+56 9…" /></Field>
        </div>
        <Field label="Fecha y hora de entrega"><input type="datetime-local" className={inputCls} value={f.delivery_at} onChange={(e) => set("delivery_at", e.target.value)} /></Field>
        <Field label="Modalidad">
          <select className={inputCls} value={f.delivery_type} onChange={(e) => set("delivery_type", e.target.value as "pickup" | "delivery")}>
            <option value="pickup">Retiro en el lugar</option>
            <option value="delivery">Delivery</option>
          </select>
        </Field>
        {f.delivery_type === "delivery" && (
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><Field label="Dirección"><input className={inputCls} maxLength={200} value={f.delivery_address} onChange={(e) => set("delivery_address", e.target.value)} /></Field></div>
            <Field label="Envío"><input className={inputCls} inputMode="numeric" value={f.delivery_fee} onChange={(e) => set("delivery_fee", e.target.value)} /></Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Porciones / tamaño"><input className={inputCls} maxLength={60} value={f.portions} onChange={(e) => set("portions", e.target.value)} /></Field>
          <Field label="Sabor / relleno"><input className={inputCls} maxLength={300} value={f.flavor_details} onChange={(e) => set("flavor_details", e.target.value)} /></Field>
        </div>
        <Field label="Descripción del pedido">
          <textarea className={inputCls} rows={3} maxLength={500} value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Cómo debe ser el pedido: diseño, colores, decoración…" />
        </Field>
        <Field label="Dedicatoria / texto en la torta"><input className={inputCls} maxLength={200} value={f.dedication_text} onChange={(e) => set("dedication_text", e.target.value)} /></Field>
        <Field label="Alergias / notas"><input className={inputCls} maxLength={300} value={f.allergies_notes} onChange={(e) => set("allergies_notes", e.target.value)} /></Field>
        <Field label="Observaciones">
          <textarea className={inputCls} rows={2} maxLength={500} value={f.observations} onChange={(e) => set("observations", e.target.value)} placeholder="Cualquier otro detalle a tener en cuenta" />
        </Field>

        <div>
          <span className="mb-1 block text-sm font-medium text-neutral-700">Foto de referencia</span>
          {f.reference_image_url ? (
            <div className="relative inline-block">
              <img src={f.reference_image_url} alt="Referencia" className="h-28 w-28 rounded-xl border object-cover" />
              <button type="button" aria-label="Quitar foto" onClick={() => set("reference_image_url", null)} className="absolute -right-2 -top-2 rounded-full bg-red-600 p-1 text-white"><X size={14} /></button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed p-3 text-neutral-600">
              <Camera size={20} /> Subir foto
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const url = await run(() => compressImage(file));
                if (url) set("reference_image_url", url);
              }} />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Precio total"><input className={inputCls} inputMode="numeric" value={f.total_price} onChange={(e) => set("total_price", e.target.value)} /></Field>
          <Field label="Seña pagada"><input className={inputCls} inputMode="numeric" value={f.deposit_paid} onChange={(e) => set("deposit_paid", e.target.value)} /></Field>
        </div>
        <p className="rounded-xl bg-brand-50 p-3 text-sm font-semibold text-brand-800">Saldo a cobrar: {money(balance)}</p>
        <button disabled={busy} className={`${btnPrimary} w-full`}>{order ? "Guardar cambios" : "Crear pedido"}</button>
      </form>
    </Modal>
  );
}
