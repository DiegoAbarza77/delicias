// Borra de Supabase los datos creados por las pruebas de navegador (solo lo creado DESDE una fecha).
// Uso: node --env-file=.env.local scripts/cleanup-e2e-supabase.mjs --since 2026-12-11T20:00:00Z --yes
// No imprime claves. No toca nada anterior a --since.
import { createClient } from "@supabase/supabase-js";

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const since = arg("--since");
if (!since || Number.isNaN(Date.parse(since)) || !process.argv.includes("--yes")) {
  console.log("Uso: --since <fecha ISO> --yes   (borra solo lo creado desde esa fecha)");
  process.exit(2);
}
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const sinceIso = new Date(since).toISOString();

const report = {};
const del = async (label, q) => {
  const r = await q.select("*", { count: "exact", head: false });
  report[label] = r.error ? `ERR ${r.error.message.slice(0, 80)}` : (r.data ?? []).length;
};

// Orden por dependencias (los pedidos borran sus notas en cascada)
await del("gastos", db.from("expenses").delete().gte("created_at", sinceIso));
await del("faltantes", db.from("shopping_items").delete().gte("created_at", sinceIso));
await del("pedidos", db.from("orders").delete().gte("created_at", sinceIso));
await del("clientes", db.from("customers").delete().gte("created_at", sinceIso));
await del("catálogo", db.from("catalog_products").delete().gte("created_at", sinceIso));
await del("sesiones", db.from("sessions").delete().gte("created_at", sinceIso));
await del("intentos de PIN", db.from("auth_attempts").delete().gte("first_failure_at", sinceIso));

let files = 0;
for (const b of ["order-references", "finished-cakes"]) {
  const paths = [];
  for (const f of (await db.storage.from(b).list("", { limit: 1000 })).data ?? []) {
    if (f.id) { if (f.created_at >= sinceIso) paths.push(f.name); }
    else for (const i of (await db.storage.from(b).list(f.name, { limit: 1000 })).data ?? []) if (i.created_at >= sinceIso) paths.push(`${f.name}/${i.name}`);
  }
  if (paths.length) await db.storage.from(b).remove(paths);
  files += paths.length;
}
report["fotos"] = files;
console.log("Borrado desde", sinceIso + ":", JSON.stringify(report));
