"use client";
import { Download, Search, ShieldAlert, Trash2, UserRound, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Shell } from "@/components/Shell";
import { Empty, Modal, btnGhost, run, toast } from "@/components/ui";
import { data, useData } from "@/lib/data";
import { fmtDateTime } from "@/lib/format";
import { PRIVACY, buildCustomerExport, listCustomers, overRetention, type CustomerSummary } from "@/lib/privacy";

function download(c: CustomerSummary, orders: Parameters<typeof buildCustomerExport>[0], notes: Parameters<typeof buildCustomerExport>[1]) {
  const json = JSON.stringify(buildCustomerExport(orders, notes, c.phone, new Date()), null, 2);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = `datos-${c.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function ClientesPage() {
  const s = useData();
  const [q, setQ] = useState("");
  const [onlyOld, setOnlyOld] = useState(false);
  const [target, setTarget] = useState<CustomerSummary | null>(null);
  const now = useMemo(() => new Date(), []);

  const all = useMemo(() => listCustomers(s.orders), [s.orders]);
  const old = all.filter((c) => overRetention(c, now));
  const needle = q.trim().toLowerCase().replace(/[\s+-]/g, "");
  const list = (onlyOld ? old : all).filter(
    (c) => !needle || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.phone.replace(/\D/g, "").includes(needle),
  );

  return (
    <Shell allow={["attendance"]}>
      <div>
        <h1 className="text-2xl font-extrabold text-brand-800">Clientes</h1>
        <p className="text-sm text-neutral-600">Atiende los derechos de privacidad: entrega una copia de los datos de una persona o elimínalos.</p>
      </div>

      {old.length > 0 && (
        <button onClick={() => setOnlyOld((v) => !v)} aria-pressed={onlyOld}
          className="flex w-full animate-rise items-start gap-3 rounded-2xl bg-amber-100 px-4 py-3 text-left text-sm text-amber-900 transition hover:bg-amber-200 active:scale-[0.99]">
          <ShieldAlert size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>{old.length} cliente{old.length > 1 ? "s" : ""}</strong> sin pedidos hace más de {PRIVACY.retentionMonths.orders} meses (plazo de conservación propuesto).
            <span className="block font-semibold underline">{onlyOld ? "Ver todos los clientes" : "Ver solo esos clientes"}</span>
          </span>
        </button>
      )}

      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" aria-hidden="true" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o teléfono…" aria-label="Buscar clientes"
          className="w-full rounded-2xl border border-brand-100 bg-white py-3 pl-10 pr-10 text-base shadow-sm transition placeholder:text-neutral-400 focus:border-brand-400 focus:outline-none focus:ring-4 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden" />
        {q && <button onClick={() => setQ("")} aria-label="Limpiar búsqueda" className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-neutral-500 hover:bg-brand-50"><X size={16} /></button>}
      </div>

      {list.length === 0 ? <Empty>{all.length === 0 ? "Aún no hay clientes." : "Ningún cliente coincide."}</Empty> : (
        <ul className="space-y-2.5">
          {list.map((c) => (
            <li key={c.phone} className="animate-rise rounded-3xl border border-brand-100 bg-white p-4 shadow-sm shadow-brand-900/5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-100 text-brand-600"><UserRound size={20} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-brand-800">{c.name}</p>
                  <p className="text-sm text-neutral-600">{c.phone}</p>
                  <p className="text-xs text-neutral-500">
                    {c.orders} pedido{c.orders > 1 ? "s" : ""} · último: {fmtDateTime(c.lastDelivery)}
                    {c.open > 0 && <span className="ml-1 rounded-full bg-sky-100 px-1.5 font-semibold text-sky-800">{c.open} en curso</span>}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className={btnGhost} onClick={() => { download(c, s.orders, s.notes); toast("Copia descargada"); }}>
                  <Download size={16} /> Exportar datos
                </button>
                <button className={`${btnGhost} text-red-700`} onClick={() => setTarget(c)} aria-label={`Eliminar datos de ${c.name}`}>
                  <Trash2 size={16} /> Eliminar datos
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {target && (
        <Modal title="¿Eliminar los datos de este cliente?" onClose={() => setTarget(null)}>
          {target.open > 0 ? (
            <>
              <p className="mb-4 text-sm">
                <strong>{target.name}</strong> tiene {target.open} pedido{target.open > 1 ? "s" : ""} en curso. Entrégalos o elimínalos antes de borrar sus datos.
              </p>
              <button className={`${btnGhost} w-full`} onClick={() => setTarget(null)}>Entendido</button>
            </>
          ) : (
            <>
              <div className="mb-4 space-y-2 text-sm">
                <p>Se borrarán de <strong>{target.name}</strong> ({target.phone}): nombre, teléfono, dirección, alergias, textos del pedido, mensajes internos y fotos.</p>
                <p>Se conservarán las fechas y los montos, sin identificar, para que tus cuentas sigan cuadrando.</p>
                <p className="font-semibold text-red-700">No se puede deshacer. Los respaldos ya guardados conservan una copia hasta que se reemplacen.</p>
              </div>
              <div className="flex gap-2">
                <button className={`${btnGhost} flex-1`} onClick={() => setTarget(null)}>Cancelar</button>
                <button className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 font-semibold text-white transition hover:bg-red-700 active:scale-[0.97]"
                  onClick={async () => {
                    const ok = await run(() => data.customers.erase(target.phone).then(() => true), "Datos eliminados");
                    if (ok) setTarget(null);
                  }}>
                  Eliminar datos
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </Shell>
  );
}
