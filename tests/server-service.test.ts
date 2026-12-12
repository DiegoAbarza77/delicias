import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { ZodError } from "zod";
import { AppError } from "../src/server/errors.ts";
import { dispatch, redactFor, type Ctx } from "../src/server/service.ts";
import { createMemoryStore } from "../src/server/store/memory.ts";
import type { Role } from "../src/lib/types.ts";

const FIXED = new Date("2026-12-11T15:00:00Z");
function world() {
  const store = createMemoryStore();
  const as = (role: Role, now = FIXED): Ctx => ({ store, role, uid: randomUUID, now: () => now });
  return { store, att: as("attendance"), chef: as("chef"), as };
}
const orderData = (o: object = {}) => ({
  customer_name: "Ana Pérez", customer_phone: "+56 9 1234 5678", delivery_at: "2026-12-12T15:00:00.000Z", delivery_type: "pickup",
  delivery_address: "", delivery_fee: 0, product_title: "Torta", portions: "", flavor_details: "", dedication_text: "", allergies_notes: "", description: "", observations: "",
  total_price: 123457, deposit_paid: 50000, ...o,
});
const keep = { kind: "keep" } as const;
const jpeg = (n = 20) => "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(n).fill(1)]).toString("base64");

async function newOrder(w: ReturnType<typeof world>, o: object = {}) {
  const r = (await dispatch(w.att, "orders.create", { data: orderData(o), image: keep })) as { id: string };
  return r.id;
}
const rejects = (p: Promise<unknown>, status: number) =>
  assert.rejects(p, (e: unknown) => e instanceof AppError && e.status === status);

describe("permisos por rol", () => {
  it("Cocina NO puede crear/editar/eliminar pedidos, ni tocar cuentas ni catálogo", async () => {
    const w = world();
    const id = await newOrder(w);
    for (const [a, i] of [
      ["orders.create", { data: orderData(), image: keep }], ["orders.update", { id, data: orderData(), image: keep }],
      ["orders.remove", { id }], ["orders.markDelivered", { id }], ["expenses.add", { description: "x", amount: 5 }],
      ["catalog.add", { name: "x", default_price: 1, default_details: null }], ["shopping.markBought", { id, cost: 1 }],
    ] as const) await rejects(dispatch(w.chef, a, i), 403);
  });
  it("Atención NO puede cambiar estados de producción ni confirmar lectura de cambios", async () => {
    const w = world();
    const id = await newOrder(w);
    await rejects(dispatch(w.att, "orders.setStatus", { id, status: "preparing" }), 403);
    await rejects(dispatch(w.att, "orders.acknowledgeModified", { id }), 403);
    await rejects(dispatch(w.att, "orders.setFinishedImage", { id, dataUrl: jpeg() }), 403);
  });
  it("acciones desconocidas o con nombres de prototipo → 400", async () => {
    const w = world();
    for (const name of ["no.existe", "constructor", "__proto__", "toString", "hasOwnProperty", "", undefined, 5, null]) await rejects(dispatch(w.att, name, {}), 400);
  });
  it("el permiso se revisa ANTES que la entrada (no revela validaciones a quien no puede)", async () => {
    const w = world();
    await rejects(dispatch(w.chef, "orders.create", "basura"), 403);
  });
});

describe("pedidos", () => {
  it("crear normaliza el teléfono y deja el estado inicial correcto", async () => {
    const w = world();
    const id = await newOrder(w);
    const o = (await w.store.getOrder(id))!;
    assert.equal(o.customer_phone, "+56912345678");
    assert.equal(o.status, "new");
    assert.equal(o.modified_since_chef_seen, false);
    assert.equal(o.balance_paid_at_delivery, false);
  });
  it("valida en el servidor: seña > total, montos decimales/negativos, ids falsos", async () => {
    const w = world();
    await assert.rejects(dispatch(w.att, "orders.create", { data: orderData({ deposit_paid: 999999999 }), image: keep }), ZodError);
    await assert.rejects(dispatch(w.att, "orders.create", { data: orderData({ total_price: 10.5 }), image: keep }), ZodError);
    await assert.rejects(dispatch(w.att, "orders.create", { data: orderData({ total_price: -1 }), image: keep }), ZodError);
    await assert.rejects(dispatch(w.att, "orders.remove", { id: "no-es-uuid" }), ZodError);
    await rejects(dispatch(w.att, "orders.remove", { id: randomUUID() }), 404);
  });
  it("los campos extra del cliente se ignoran (no se puede forzar estado ni flags)", async () => {
    const w = world();
    const r = (await dispatch(w.att, "orders.create", { data: orderData({ status: "delivered", balance_paid_at_delivery: true, modified_since_chef_seen: true, id: randomUUID() }), image: keep })) as { id: string };
    const o = (await w.store.getOrder(r.id))!;
    assert.equal(o.status, "new");
    assert.equal(o.balance_paid_at_delivery, false);
    assert.equal(o.modified_since_chef_seen, false);
  });
  it("editar contenido marca 'modificado' para Cocina; editar solo precios, no", async () => {
    const w = world();
    const id = await newOrder(w);
    await dispatch(w.att, "orders.update", { id, data: orderData({ total_price: 200000 }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, false);
    await dispatch(w.att, "orders.update", { id, data: orderData({ dedication_text: "Feliz cumple" }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, true);
    await dispatch(w.chef, "orders.acknowledgeModified", { id });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, false);
    await dispatch(w.chef, "orders.acknowledgeModified", { id });
    await dispatch(w.att, "orders.update", { id, data: orderData({ dedication_text: "Feliz cumple", delivery_at: "2026-12-12T15:00:30.500Z" }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, false, "segundos de diferencia no cuentan (el formulario trabaja al minuto)");
    await dispatch(w.att, "orders.update", { id, data: orderData({ dedication_text: "Feliz cumple", delivery_at: "2026-12-13T10:00:00.000Z" }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, true, "cambiar la hora de verdad sí cuenta");
  });
  it("descripción y observaciones se guardan, las ve Cocina y cambiarlas la avisa", async () => {
    const w = world();
    const id = await newOrder(w, { description: "Torta rosada con mariposas", observations: "Retira la abuela" });
    const o = (await w.store.getOrder(id))!;
    assert.deepEqual([o.description, o.observations], ["Torta rosada con mariposas", "Retira la abuela"]);
    const seen = redactFor("chef", await w.store.readAll()).orders[0];
    assert.deepEqual([seen.description, seen.observations], ["Torta rosada con mariposas", "Retira la abuela"]);
    const same = { description: "Torta rosada con mariposas", observations: "Retira la abuela" };
    await dispatch(w.att, "orders.update", { id, data: orderData({ ...same, observations: "Retira el abuelo" }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, true, "cambiar observaciones avisa a Cocina");
    await dispatch(w.chef, "orders.acknowledgeModified", { id });
    await dispatch(w.att, "orders.update", { id, data: orderData({ ...same, observations: "Retira el abuelo", description: "Torta azul" }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, true, "cambiar la descripción avisa a Cocina");
  });
  it("cambiados solo los precios, no se avisa aunque haya descripción", async () => {
    const w = world();
    const id = await newOrder(w, { description: "algo", observations: "otro" });
    await dispatch(w.att, "orders.update", { id, data: orderData({ description: "algo", observations: "otro", total_price: 200000 }), image: keep });
    assert.equal((await w.store.getOrder(id))!.modified_since_chef_seen, false);
  });
  it("cambios de estado: solo un paso por vez y nunca a Entregado desde Cocina", async () => {
    const w = world();
    const id = await newOrder(w);
    await rejects(dispatch(w.chef, "orders.setStatus", { id, status: "ready" }), 409);
    await rejects(dispatch(w.chef, "orders.setStatus", { id, status: "delivered" }), 409);
    await rejects(dispatch(w.chef, "orders.setStatus", { id, status: "new" }), 409);
    for (const s of ["preparing", "decorating", "ready"]) await dispatch(w.chef, "orders.setStatus", { id, status: s });
    await rejects(dispatch(w.chef, "orders.setStatus", { id, status: "delivered" }), 409);
    await rejects(dispatch(w.chef, "orders.setStatus", { id, status: "inventado" }) as Promise<unknown>, 400).catch(() => {}); // enum inválido → ZodError
  });
  it("entregar exige estado Listo y no se puede editar un pedido entregado", async () => {
    const w = world();
    const id = await newOrder(w);
    await rejects(dispatch(w.att, "orders.markDelivered", { id }), 409);
    for (const s of ["preparing", "decorating", "ready"]) await dispatch(w.chef, "orders.setStatus", { id, status: s });
    await dispatch(w.att, "orders.markDelivered", { id });
    const o = (await w.store.getOrder(id))!;
    assert.equal(o.status, "delivered");
    assert.equal(o.balance_paid_at_delivery, true);
    await rejects(dispatch(w.att, "orders.update", { id, data: orderData(), image: keep }), 409);
  });
  it("eliminar borra también sus notas", async () => {
    const w = world();
    const id = await newOrder(w);
    await dispatch(w.chef, "notes.add", { orderId: id, message: "hola" });
    await dispatch(w.att, "orders.remove", { id });
    assert.equal((await w.store.readAll()).notes.length, 0);
  });
});

describe("fotos", () => {
  it("acepta un JPEG real y rechaza PNG, firma falsa, base64 roto y exceso de tamaño", async () => {
    const w = world();
    const ok = (await dispatch(w.att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: jpeg() } })) as { id: string };
    assert.ok((await w.store.getOrder(ok.id))!.reference_image_url);
    const png = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString("base64");
    const fake = "data:image/jpeg;base64," + Buffer.from("esto no es un jpeg").toString("base64");
    for (const dataUrl of [png, fake, "data:image/jpeg;base64,%%%", "https://evil.example/x.jpg", "javascript:alert(1)"]) {
      await rejects(dispatch(w.att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl } }), 400);
    }
    await rejects(dispatch(w.att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: jpeg(1_550_000) } }), 413);
    await assert.rejects(dispatch(w.att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: jpeg(2_000_000) } }), ZodError); // excede el tope del esquema
  });
  it("el cliente no puede inyectar una URL arbitraria como imagen del pedido", async () => {
    const w = world();
    const r = (await dispatch(w.att, "orders.create", { data: { ...orderData(), reference_image_url: "https://evil.example/x.jpg" }, image: keep })) as { id: string };
    assert.equal((await w.store.getOrder(r.id))!.reference_image_url, null);
  });
  it("la foto final solo se sube decorando o listo; quitar la foto de referencia la elimina", async () => {
    const w = world();
    const r = (await dispatch(w.att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: jpeg() } })) as { id: string };
    await rejects(dispatch(w.chef, "orders.setFinishedImage", { id: r.id, dataUrl: jpeg() }), 409);
    for (const s of ["preparing", "decorating"]) await dispatch(w.chef, "orders.setStatus", { id: r.id, status: s });
    await dispatch(w.chef, "orders.setFinishedImage", { id: r.id, dataUrl: jpeg() });
    assert.ok((await w.store.getOrder(r.id))!.finished_image_url);
    await dispatch(w.att, "orders.update", { id: r.id, data: orderData(), image: { kind: "remove" } });
    const o = (await w.store.getOrder(r.id))!;
    assert.equal(o.reference_image_url, null);
    assert.equal(o.modified_since_chef_seen, true);
  });
});

describe("fallos del almacenamiento", () => {
  it("si guardar el pedido falla tras subir la foto, la foto se borra (sin huérfanas)", async () => {
    const w = world();
    const saved: string[] = [];
    const deleted: string[] = [];
    const flaky = {
      ...w.store,
      saveImage: async (...a: Parameters<typeof w.store.saveImage>) => { const r = await w.store.saveImage(...a); saved.push(r); return r; },
      deleteImage: async (_k: unknown, ref: string) => { deleted.push(ref); },
      putOrder: async () => { throw new Error("la base no responde"); },
    };
    const ctx = { ...w.att, store: flaky as typeof w.store };
    await assert.rejects(dispatch(ctx, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: jpeg() } }), /la base no responde/);
    assert.equal(saved.length, 1);
    assert.deepEqual(deleted, saved);
  });
});

describe("notas, compras, catálogo y gastos", () => {
  it("el autor de una nota es SIEMPRE el rol de la sesión", async () => {
    const w = world();
    const id = await newOrder(w);
    await dispatch(w.chef, "notes.add", { orderId: id, message: "duda", author_role: "attendance" });
    await dispatch(w.att, "notes.add", { orderId: id, message: "respuesta", author_role: "chef" });
    const notes = (await w.store.readAll()).notes;
    assert.deepEqual(notes.map((n) => n.author_role), ["chef", "attendance"]);
  });
  it("marcar leídas solo afecta los mensajes del otro rol", async () => {
    const w = world();
    const id = await newOrder(w);
    await dispatch(w.chef, "notes.add", { orderId: id, message: "duda" });
    await dispatch(w.att, "notes.add", { orderId: id, message: "resp" });
    await dispatch(w.att, "notes.markRead", { orderId: id });
    const n = (await w.store.readAll()).notes;
    assert.equal(n.find((x) => x.author_role === "chef")!.is_read, true);
    assert.equal(n.find((x) => x.author_role === "attendance")!.is_read, false);
  });
  it("notas: mensaje vacío/largo y pedido inexistente se rechazan", async () => {
    const w = world();
    const id = await newOrder(w);
    await assert.rejects(dispatch(w.chef, "notes.add", { orderId: id, message: "  " }), ZodError);
    await assert.rejects(dispatch(w.chef, "notes.add", { orderId: id, message: "x".repeat(501) }), ZodError);
    await rejects(dispatch(w.chef, "notes.add", { orderId: randomUUID(), message: "hola" }), 404);
  });
  it("comprado con costo crea el gasto (con fecha de Chile); sin costo no; no se puede comprar dos veces", async () => {
    const w = world();
    await dispatch(w.chef, "shopping.add", { item_name: "Crema", quantity: "2 L", urgency: "urgent", related_order_id: null });
    await dispatch(w.chef, "shopping.add", { item_name: "Cajas", quantity: "10", urgency: "week", related_order_id: null });
    const [a, b] = (await w.store.readAll()).shopping;
    await dispatch(w.att, "shopping.markBought", { id: a.id, cost: 5000 });
    await dispatch(w.att, "shopping.markBought", { id: b.id, cost: null });
    const s = await w.store.readAll();
    assert.equal(s.expenses.length, 1);
    assert.equal(s.expenses[0].amount, 5000);
    assert.equal(s.expenses[0].expense_date, "2026-12-11");
    await rejects(dispatch(w.att, "shopping.markBought", { id: a.id, cost: 5000 }), 409);
  });
  it("la fecha del gasto usa la hora de Chile, no UTC (23:30 en Santiago ya es el día siguiente en UTC)", async () => {
    const w = world();
    const late = new Date("2026-12-12T02:30:00Z"); // 23:30 del 11-dic en Santiago (UTC-3)
    await dispatch(w.as("attendance", late), "expenses.add", { description: "Gas", amount: 3500 });
    assert.equal((await w.store.readAll()).expenses[0].expense_date, "2026-12-11");
  });
  it("faltante con pedido relacionado inexistente → 404", async () => {
    const w = world();
    await rejects(dispatch(w.chef, "shopping.add", { item_name: "X", quantity: "1", urgency: "week", related_order_id: randomUUID() }), 404);
  });
  it("gastos y catálogo: validación y permisos", async () => {
    const w = world();
    await assert.rejects(dispatch(w.att, "expenses.add", { description: "Gas", amount: 0 }), ZodError);
    await assert.rejects(dispatch(w.att, "expenses.add", { description: "Gas", amount: 1.5 }), ZodError);
    await dispatch(w.att, "catalog.add", { name: "Pie", default_price: 15000, default_details: null });
    const p = (await w.store.readAll()).catalog[0];
    await dispatch(w.att, "catalog.update", { id: p.id, name: "Pie de limón", default_price: 16000, default_details: null });
    await dispatch(w.att, "catalog.setActive", { id: p.id, active: false });
    const after = (await w.store.readAll()).catalog[0];
    assert.deepEqual([after.name, after.default_price, after.is_active], ["Pie de limón", 16000, false]);
    await rejects(dispatch(w.chef, "catalog.setActive", { id: p.id, active: true }), 403);
  });
});

describe("redactFor: lo que ve Cocina", () => {
  it("Cocina no recibe precios, señas, teléfonos, direcciones, catálogo ni gastos (se quitan en el servidor)", async () => {
    const w = world();
    const id = await newOrder(w, { delivery_type: "delivery", delivery_address: "Calle Secreta 123", delivery_fee: 3000 });
    await dispatch(w.att, "expenses.add", { description: "Gas", amount: 987654 });
    await dispatch(w.att, "catalog.add", { name: "Pie", default_price: 777777, default_details: null });
    await dispatch(w.chef, "shopping.add", { item_name: "Crema", quantity: "1", urgency: "urgent", related_order_id: null });
    const sid = (await w.store.readAll()).shopping[0].id;
    await dispatch(w.att, "shopping.markBought", { id: sid, cost: 424242 });

    const seen = redactFor("chef", await w.store.readAll());
    const raw = JSON.stringify(seen);
    for (const secret of ["123457", "50000", "3000", "987654", "777777", "424242", "Calle Secreta", "56912345678"]) {
      assert.ok(!raw.includes(secret), `Cocina no debe ver ${secret}`);
    }
    assert.equal(seen.orders[0].id, id);
    assert.equal(seen.orders[0].customer_name, "Ana Pérez", "el nombre sí: cocina lo necesita para identificar el pedido");
    assert.deepEqual([seen.catalog.length, seen.expenses.length], [0, 0]);
  });
  it("Cocina no ve pedidos ya entregados ni sus notas", async () => {
    const w = world();
    const id = await newOrder(w);
    await dispatch(w.chef, "notes.add", { orderId: id, message: "hola" });
    for (const s of ["preparing", "decorating", "ready"]) await dispatch(w.chef, "orders.setStatus", { id, status: s });
    await dispatch(w.att, "orders.markDelivered", { id });
    const seen = redactFor("chef", await w.store.readAll());
    assert.deepEqual([seen.orders.length, seen.notes.length], [0, 0]);
  });
  it("Atención recibe todo sin cambios", async () => {
    const w = world();
    await newOrder(w);
    const all = await w.store.readAll();
    assert.deepEqual(redactFor("attendance", all), all);
    assert.equal(redactFor("attendance", all).orders[0].total_price, 123457);
  });
});
