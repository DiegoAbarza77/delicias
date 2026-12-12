"use client";
import { CakeSlice, Eye, EyeOff, Pencil, Plus } from "lucide-react";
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
        <h1 className="text-2xl font-extrabold text-brand-800">Productos frecuentes</h1>
        <button className={btnPrimary} onClick={() => setForm({})}><Plus size={18} /> Nuevo</button>
      </div>
      {s.catalog.length === 0 ? <Empty>Aún no hay productos.</Empty> : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {s.catalog.map((c) => (
            <li key={c.id} className={`flex animate-rise flex-col overflow-hidden rounded-3xl border border-brand-100 bg-white shadow-sm shadow-brand-900/5 transition hover:shadow-lg hover:shadow-brand-900/10 ${c.is_active ? "" : "opacity-50"}`}>
              <div className="grid aspect-[4/3] place-items-center bg-gradient-to-br from-brand-100 via-brand-50 to-amber-100 text-brand-400" aria-hidden="true">
                <CakeSlice size={40} />
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3">
                <p className="font-bold leading-tight text-brand-800">{c.name}</p>
                <p className="text-lg font-extrabold text-amber-700">{money(c.default_price)}</p>
                {c.default_details && <p className="line-clamp-2 text-xs text-neutral-500">{c.default_details}</p>}
                <div className="mt-auto flex items-center gap-1.5 pt-2">
                  <button className={`${btnGhost} flex-1 !px-2 !py-1.5 text-sm`} onClick={() => run(() => data.catalog.setActive(c.id, !c.is_active))}>
                    {c.is_active ? <EyeOff size={14} /> : <Eye size={14} />}{c.is_active ? "Ocultar" : "Mostrar"}
                  </button>
                  <button aria-label="Editar" className="rounded-xl border border-brand-100 bg-brand-50 p-2 text-brand-700 transition hover:bg-brand-100 active:scale-90" onClick={() => setForm({ product: c })}><Pencil size={16} /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && <ProductForm product={form.product} onClose={() => setForm(null)} />}
    </Shell>
  );
}
