// Restaura un respaldo (ver backup-supabase.mjs) en un proyecto de Supabase.
//   Simulacro:   node --env-file=.env.restore scripts/restore-supabase.mjs --from backups/<carpeta>
//   Restaurar:   node --env-file=.env.restore scripts/restore-supabase.mjs --from backups/<carpeta> --yes
// - Verifica la integridad del respaldo ANTES de escribir nada.
// - Se niega a escribir si el destino ya tiene datos (para no mezclar ni pisar nada); --allow-nonempty lo permite.
// - Úsalo primero con un proyecto de PRUEBA (con las migraciones 0001, 0002, 0003 ya ejecutadas), nunca con el real a ciegas.
import { createClient } from "@supabase/supabase-js";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BUCKETS, TABLES, checkBackup } from "./lib/backup-format.mjs";

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else out.push(path.relative(base, p).split(path.sep).join("/"));
  }
  return out;
}

/** Restaura `dir` en `db`. Con apply=false solo informa. Devuelve el informe con los conteos esperados y los encontrados. */
export async function restore(db, dir, { apply = false, allowNonEmpty = false, log = console.log } = {}) {
  const { manifest, problems } = await checkBackup(dir);
  if (problems.length) throw new Error("El respaldo no es íntegro: " + problems.join("; "));

  const count = async (t) => {
    const { count: n, error } = await db.from(t).select("*", { count: "exact", head: true });
    if (error) throw new Error(`contar ${t}: ${error.message}`);
    return n ?? 0;
  };
  if (!allowNonEmpty) {
    for (const t of TABLES) if ((await count(t)) > 0) throw new Error(`El destino ya tiene datos en ${t}. Restaura en un proyecto vacío (o usa --allow-nonempty).`);
  }
  log(`Respaldo del ${manifest.createdAt}:`, JSON.stringify(manifest.counts));
  if (!apply) { log("Simulacro: no se escribió nada. Agrega --yes para restaurar."); return { applied: false, manifest }; }

  for (const t of TABLES) {
    const rows = JSON.parse(await readFile(path.join(dir, `${t}.json`), "utf8"));
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await db.from(t).upsert(rows.slice(i, i + 500), { onConflict: "id" });
      if (error) throw new Error(`escribir ${t}: ${error.message}`);
    }
    log(`  ${t}: ${rows.length}`);
  }
  for (const b of BUCKETS) {
    const prefix = `storage/${b}/`;
    for (const rel of (await walk(path.join(dir, "storage", b)).catch(() => []))) {
      const bytes = await readFile(path.join(dir, prefix, rel));
      const { error } = await db.storage.from(b).upload(rel, bytes, { contentType: "image/jpeg", upsert: true });
      if (error) throw new Error(`subir ${b}/${rel}: ${error.message}`);
    }
  }

  // Comprobación final: lo que hay ahora en el destino debe coincidir con el manifiesto.
  const mismatches = [];
  for (const t of TABLES) {
    const n = await count(t);
    if (n !== manifest.counts[t]) mismatches.push(`${t}: destino ${n}, respaldo ${manifest.counts[t]}`);
  }
  if (mismatches.length) throw new Error("La restauración no coincide con el respaldo: " + mismatches.join("; "));
  log("Restauración completa y verificada (conteos iguales al respaldo).");
  return { applied: true, manifest };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
  const from = arg("--from");
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!from || !url || !key) {
    console.error("Uso: node --env-file=.env.restore scripts/restore-supabase.mjs --from <carpeta> [--yes] [--allow-nonempty]");
    process.exit(2);
  }
  console.log("Destino:", new URL(url).host);
  const db = createClient(url, key, { auth: { persistSession: false } });
  await restore(db, from, { apply: process.argv.includes("--yes"), allowNonEmpty: process.argv.includes("--allow-nonempty") })
    .catch((e) => { console.error("Error:", e.message); process.exit(1); });
}
