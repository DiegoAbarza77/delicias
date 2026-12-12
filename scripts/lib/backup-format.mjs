// Formato común del respaldo (lo usan backup-supabase.mjs y restore-supabase.mjs).
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

// Orden por dependencias (también el de la restauración). No se respaldan `sessions` ni `auth_attempts`:
// son estado temporal de seguridad; tras restaurar, los dispositivos simplemente vuelven a iniciar sesión.
export const TABLES = ["customers", "orders", "order_notes", "catalog_products", "shopping_items", "expenses"];
export const BUCKETS = ["order-references", "finished-cakes"];

export const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

/** Comprueba hashes y conteos. Devuelve { manifest, problems: string[] } sin terminar el proceso. */
export async function checkBackup(dir) {
  const manifest = JSON.parse(await readFile(path.join(dir, "manifest.json"), "utf8"));
  const problems = [];
  for (const [file, expected] of Object.entries(manifest.files)) {
    const ok = await readFile(path.join(dir, file)).then((b) => sha256(b) === expected, () => false);
    if (!ok) problems.push(`corrupto o ausente: ${file}`);
  }
  for (const t of TABLES) {
    const rows = await readFile(path.join(dir, `${t}.json`), "utf8").then(JSON.parse, () => null);
    if (!rows) problems.push(`no se puede leer ${t}.json`);
    else if (rows.length !== manifest.counts[t]) problems.push(`${t}: ${rows.length} filas, el manifiesto dice ${manifest.counts[t]}`);
  }
  return { manifest, problems };
}
