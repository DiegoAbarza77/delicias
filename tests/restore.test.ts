import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
// @ts-expect-error módulo .mjs sin tipos
import { restore } from "../scripts/restore-supabase.mjs";
// @ts-expect-error módulo .mjs sin tipos
import { TABLES, sha256 } from "../scripts/lib/backup-format.mjs";

type Row = Record<string, unknown>;

/** Base simulada: guarda filas y archivos en memoria con la misma forma de llamadas que usa el script. */
function fakeDb(initial: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = Object.fromEntries(TABLES.map((t: string) => [t, [...(initial[t] ?? [])]]));
  const files = new Map<string, Uint8Array>();
  const db = {
    from: (t: string) => ({
      select: async () => ({ count: tables[t].length, error: null }),
      upsert: async (rows: Row[]) => {
        for (const r of rows) {
          const i = tables[t].findIndex((x) => x.id === r.id);
          if (i >= 0) tables[t][i] = r; else tables[t].push(r);
        }
        return { error: null };
      },
    }),
    storage: { from: (b: string) => ({ upload: async (p: string, bytes: Uint8Array) => { files.set(`${b}/${p}`, bytes); return { error: null }; } }) },
  };
  return { db, tables, files };
}

async function makeBackup() {
  const dir = await mkdtemp(path.join(tmpdir(), "backup-test-"));
  const data: Record<string, Row[]> = {
    customers: [{ id: "c1", name: "Ana", phone: "+56911111111" }],
    orders: [{ id: "o1", customer_id: "c1", total_price: 25000 }, { id: "o2", customer_id: "c1", total_price: 18000 }],
    order_notes: [{ id: "n1", order_id: "o1", message: "hola" }],
    catalog_products: [], shopping_items: [], expenses: [],
  };
  const files: Record<string, string> = {};
  const counts: Record<string, number> = {};
  for (const t of TABLES) {
    const buf = Buffer.from(JSON.stringify(data[t] ?? []));
    await writeFile(path.join(dir, `${t}.json`), buf);
    files[`${t}.json`] = sha256(buf);
    counts[t] = (data[t] ?? []).length;
  }
  const photo = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  await mkdir(path.join(dir, "storage", "order-references", "o1"), { recursive: true });
  await writeFile(path.join(dir, "storage", "order-references", "o1", "a.jpg"), photo);
  files["storage/order-references/o1/a.jpg"] = sha256(photo);
  await writeFile(path.join(dir, "manifest.json"), JSON.stringify({ createdAt: "2026-01-01T00:00:00Z", counts, files }));
  return dir;
}

const quiet = { log: () => {} };

describe("restauración de respaldos", () => {
  it("simulacro: no escribe nada", async () => {
    const dir = await makeBackup();
    const { db, tables, files } = fakeDb();
    const r = await restore(db, dir, quiet);
    assert.equal(r.applied, false);
    assert.equal(tables.orders.length, 0);
    assert.equal(files.size, 0);
  });

  it("restaura filas y fotos, y los conteos coinciden con el respaldo", async () => {
    const dir = await makeBackup();
    const { db, tables, files } = fakeDb();
    const r = await restore(db, dir, { ...quiet, apply: true });
    assert.equal(r.applied, true);
    assert.deepEqual([tables.customers.length, tables.orders.length, tables.order_notes.length], [1, 2, 1]);
    assert.deepEqual([...files.get("order-references/o1/a.jpg")!], [0xff, 0xd8, 0xff, 0xd9]);
  });

  it("restaurar dos veces no duplica nada", async () => {
    const dir = await makeBackup();
    const { db, tables } = fakeDb();
    await restore(db, dir, { ...quiet, apply: true });
    await restore(db, dir, { ...quiet, apply: true, allowNonEmpty: true });
    assert.equal(tables.orders.length, 2);
  });

  it("se niega a escribir en un destino que ya tiene datos", async () => {
    const dir = await makeBackup();
    const { db, tables } = fakeDb({ orders: [{ id: "x" }] });
    await assert.rejects(restore(db, dir, { ...quiet, apply: true }), /ya tiene datos en orders/);
    assert.equal(tables.customers.length, 0);
  });

  it("rechaza un respaldo alterado antes de escribir", async () => {
    const dir = await makeBackup();
    await writeFile(path.join(dir, "orders.json"), JSON.stringify([{ id: "o1", total_price: 1 }]));
    const { db, tables } = fakeDb();
    await assert.rejects(restore(db, dir, { ...quiet, apply: true }), /no es íntegro.*orders\.json/);
    assert.equal(tables.customers.length, 0);
  });
});
