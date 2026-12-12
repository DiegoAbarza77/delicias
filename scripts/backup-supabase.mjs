// Respaldo completo de Supabase (datos + fotos) a una carpeta local, con manifiesto y hashes SHA-256.
//   Respaldar:  node --env-file=.env.local scripts/backup-supabase.mjs
//   Verificar:  node scripts/backup-supabase.mjs --verify backups/<carpeta>
// Solo LEE de Supabase. No imprime claves. La carpeta `backups/` está ignorada por Git:
// contiene datos personales de clientes (nombres, teléfonos, direcciones) y fotos; guárdala cifrada y fuera del repositorio.
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { BUCKETS, TABLES, checkBackup, sha256 } from "./lib/backup-format.mjs";

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };

async function verify(dir) {
  const { manifest, problems } = await checkBackup(dir);
  for (const p of problems) console.log("  ✗", p);
  console.log(problems.length ? `Respaldo CON PROBLEMAS (${problems.length}).` : `Respaldo íntegro: ${Object.keys(manifest.files).length} archivos verificados (${manifest.createdAt}).`);
  process.exit(problems.length ? 1 : 0);
}

async function listAll(db, bucket, prefix = "") {
  const out = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw new Error(`listar ${bucket}: ${error.message}`);
    for (const f of data) {
      if (f.id) out.push(prefix ? `${prefix}/${f.name}` : f.name);
      else out.push(...(await listAll(db, bucket, prefix ? `${prefix}/${f.name}` : f.name)));
    }
    if (data.length < 1000) return out;
  }
}

async function backup() {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) { console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (usa --env-file=.env.local)."); process.exit(2); }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(arg("--out") ?? "backups", stamp);
  await mkdir(dir, { recursive: true });

  const files = {}, counts = {};
  const put = async (rel, buf) => { await mkdir(path.dirname(path.join(dir, rel)), { recursive: true }); await writeFile(path.join(dir, rel), buf); files[rel] = sha256(buf); };

  for (const t of TABLES) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(t).select("*").order("created_at", { ascending: true }).order("id").range(from, from + 999);
      if (error) throw new Error(`leer ${t}: ${error.message}`);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    counts[t] = rows.length;
    await put(`${t}.json`, Buffer.from(JSON.stringify(rows, null, 2)));
  }

  for (const b of BUCKETS) {
    const paths = await listAll(db, b);
    counts[`fotos:${b}`] = paths.length;
    for (const p of paths) {
      const { data, error } = await db.storage.from(b).download(p);
      if (error) throw new Error(`descargar ${b}/${p}: ${error.message}`);
      await put(`storage/${b}/${p}`, Buffer.from(await data.arrayBuffer()));
    }
  }

  await writeFile(path.join(dir, "manifest.json"), JSON.stringify({ createdAt: new Date().toISOString(), counts, files }, null, 2));
  console.log("Respaldo creado en", dir);
  console.log("Conteos:", JSON.stringify(counts));
  const { problems } = await checkBackup(dir);
  console.log(problems.length ? `Respaldo CON PROBLEMAS: ${problems.join("; ")}` : "Respaldo íntegro.");
  if (problems.length) process.exit(1);
}

const v = arg("--verify");
await (v ? verify(v) : backup()).catch((e) => { console.error("Error:", e.message); process.exit(1); });
