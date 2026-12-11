"use client";
import { useState } from "react";
import { data } from "@/lib/data";
import type { Order, Urgency } from "@/lib/types";
import { Field, Modal, btnPrimary, inputCls, run } from "./ui";

export function ShoppingModal({ orders, onClose, relatedId }: { orders: Order[]; onClose: () => void; relatedId?: string }) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("urgent");
  const [related, setRelated] = useState(relatedId ?? "");
  const open = orders.filter((o) => o.status !== "delivered");

  return (
    <Modal title="Falta comprar" onClose={onClose}>
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run(
            () => data.shopping.add({ item_name: name, quantity: qty, urgency, related_order_id: related || null }).then(() => true),
            "Faltante reportado",
          );
          if (ok) onClose();
        }}
      >
        <Field label="Ítem"><input className={inputCls} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Cantidad"><input className={inputCls} value={qty} maxLength={40} onChange={(e) => setQty(e.target.value)} placeholder="Ej: 3 kg" /></Field>
        <Field label="Urgencia">
          <select className={inputCls} value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency)}>
            <option value="urgent">Urgente hoy</option>
            <option value="week">Para esta semana</option>
          </select>
        </Field>
        <Field label="Pedido relacionado (opcional)">
          <select className={inputCls} value={related} onChange={(e) => setRelated(e.target.value)}>
            <option value="">— Ninguno —</option>
            {open.map((o) => <option key={o.id} value={o.id}>{o.customer_name} · {o.product_title}</option>)}
          </select>
        </Field>
        <button className={`${btnPrimary} w-full`}>Reportar</button>
      </form>
    </Modal>
  );
}
