"use client";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Shell } from "@/components/Shell";
import { Empty, Field, Modal, btnGhost, btnPrimary, inputCls, run } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { money } from "@/lib/format";
import type { CatalogProduct } from "@/lib/types";

function ProductForm({ product, onClose }: { product?: CatalogProduct; onClose: () => void }) {
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(String(product?.default_price ?? ""));
  const [details, setDetails] = useState(product?.default_details ?? "");
  return (
    <Modal title={product ? "Editar producto" : "Nuevo producto"} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        const input = { name, default_price: Number(price.replace(/\D/g, "")), default_details: details || null };
        const ok = await run(async () => { await (product ? data.catalog.update(product.id, input) : data.catalog.add(input)); return true; }, "Guardado");
        if (ok) onClose();
      }}>
        <Field label="Nombre"><input className={inputCls} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <Field label="Precio base"><input className={inputCls} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /></Field>
        <Field label="Detalles por defecto"><input className={inputCls} value={details} maxLength={300} onChange={(e) => setDetails(e.target.value)} /></Field>
        <button className={`${btnPrimary} w-full`}>Guardar</button>
      </form>
    </Modal>
  );
}

export default function CatalogoPage() {
  const s = useData();
  const [form, setForm] = useState<{ product?: CatalogProduct } | null>(null);
  return (
    <Shell allow={["attendance"]}>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold">Productos frecuentes</h1>
        <button className={btnPrimary} onClick={() => setForm({})}><Plus size={18} /> Nuevo</button>
      </div>
      {s.catalog.length === 0 ? <Empty>Aún no hay productos.</Empty> : (
        <ul className="space-y-2">
          {s.catalog.map((c) => (
            <li key={c.id} className={`flex items-center gap-3 rounded-xl border bg-white p-3 ${c.is_active ? "" : "opacity-50"}`}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="text-sm text-neutral-600">{money(c.default_price)}{c.default_details ? ` · ${c.default_details}` : ""}</p>
              </div>
              <button className={btnGhost} onClick={() => run(() => data.catalog.setActive(c.id, !c.is_active))}>{c.is_active ? "Ocultar" : "Mostrar"}</button>
              <button aria-label="Editar" className="p-2" onClick={() => setForm({ product: c })}><Pencil size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      {form && <ProductForm product={form.product} onClose={() => setForm(null)} />}
    </Shell>
  );
}
