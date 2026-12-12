import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { describe, it } from "node:test";
import { computeAccounts } from "../src/lib/domain.ts";
import { ERASED_NAME, ERASED_TITLE, buildCustomerExport, erasedPhone, listCustomers, overRetention, samePhone } from "../src/lib/privacy.ts";
import type { Role } from "../src/lib/types.ts";
import { AppError } from "../src/server/errors.ts";
import { dispatch, type Ctx } from "../src/server/service.ts";
import { createMemoryStore } from "../src/server/store/memory.ts";

const FIXED = new Date("2026-12-11T15:00:00Z");
function world() {
  const store = createMemoryStore();
  const deleted: string[] = [];
  const orig = store.deleteImage.bind(store);
  store.deleteImage = async (k, r) => { deleted.push(`${k}:${r.slice(0, 30)}`); return orig(k, r); };
  const as = (role: Role): Ctx => ({ store, role, uid: randomUUID, now: () => FIXED });
  return { store, att: as("attendance"), chef: as("chef"), deleted };
}
const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64");
const data = (o: object = {}) => ({
  customer_name: "Ana Pérez", customer_phone: "+56 9 1234 5678", delivery_at: "2026-12-12T15:00:00.000Z", delivery_type: "delivery",
  delivery_address: "Av. Siempre Viva 742", delivery_fee: 3000, product_title: "Torta de Sofi", portions: "20 porciones", flavor_details: "Chocolate",
  dedication_text: "Feliz cumple Sofi", allergies_notes: "Sin nueces", description: "Unicornio", observations: "Llamar al llegar", total_price: 40000, deposit_paid: 20000, ...o,
});
type W = ReturnType<typeof world>;
async function create(w: W, o: object = {}, withPhoto = false) {
  const r = (await dispatch(w.att, "orders.create", { data: data(o), image: withPhoto ? { kind: "set", dataUrl: jpeg } : { kind: "keep" } })) as { id: string };
  return r.id;
}
async function deliver(w: W, id: string) {
  for (const status of ["preparing", "decorating", "ready"]) await dispatch(w.chef, "orders.setStatus", { id, status });
  await dispatch(w.att, "orders.markDelivered", { id });
}
const rejects = (p: Promise<unknown>, status: number) => assert.rejects(p, (e: unknown) => e instanceof AppError && e.status === status);

describe("customers.erase (derecho de supresión)", () => {
  it("solo Atención puede hacerlo", async () => {
    const w = world();
    await rejects(dispatch(w.chef, "customers.erase", { phone: "+56912345678" }), 403);
  });

  it("anonimiza todos los pedidos de la persona: sin nombre, teléfono, dirección, textos, notas ni fotos", async () => {
    const w = world();
    const a = await create(w, {}, true);
    const b = await create(w, { product_title: "Cupcakes" });
    await dispatch(w.chef, "notes.add", { orderId: a, message: "Sofi es alérgica" });
    await deliver(w, a);
    await deliver(w, b);
    const r = (await dispatch(w.att, "customers.erase", { phone: "56 9 1234-5678" })) as { orders: number };
    assert.equal(r.orders, 2);
    const s = await w.store.readAll();
    assert.equal(s.orders.length, 2);
    const phones = new Set(s.orders.map((o) => o.customer_phone));
    assert.equal(phones.size, 1, "los pedidos de la misma persona comparten el mismo teléfono sustituto");
    for (const o of s.orders) {
      assert.equal(o.customer_name, ERASED_NAME);
      assert.equal(o.product_title, ERASED_TITLE);
      assert.ok(!o.customer_phone.includes("1234"));
      for (const k of ["delivery_address", "flavor_details", "dedication_text", "allergies_notes", "description", "observations", "reference_image_url", "finished_image_url"] as const) assert.equal(o[k], null, k);
    }
    assert.equal(s.notes.length, 0);
    assert.equal(w.deleted.filter((d) => d.startsWith("reference:")).length, 1, "la foto de referencia se borró");
    assert.ok(!JSON.stringify(s).includes("Sofi") && !JSON.stringify(s).includes("Siempre Viva") && !JSON.stringify(s).includes("nueces"));
  });

  it("las cuentas del negocio no cambian (montos y fechas se conservan)", async () => {
    const w = world();
    const a = await create(w);
    await deliver(w, a);
    const before = computeAccounts(await w.store.readAll());
    await dispatch(w.att, "customers.erase", { phone: "+56912345678" });
    assert.deepEqual(computeAccounts(await w.store.readAll()), before);
    const o = (await w.store.readAll()).orders[0];
    assert.equal(o.total_price, 40000);
    assert.equal(o.delivery_at, "2026-12-12T15:00:00.000Z");
  });

  it("no toca a otros clientes", async () => {
    const w = world();
    const a = await create(w);
    const other = await create(w, { customer_name: "Luis Rojas", customer_phone: "+56 9 8888 7777", delivery_address: "Calle 1" });
    await deliver(w, a);
    await deliver(w, other);
    await dispatch(w.att, "customers.erase", { phone: "+56912345678" });
    const o = await w.store.getOrder(other);
    assert.equal(o?.customer_name, "Luis Rojas");
    assert.equal(o?.delivery_address, "Calle 1");
  });

  it("con pedidos en curso responde 409 y no cambia nada", async () => {
    const w = world();
    const a = await create(w);
    await deliver(w, a);
    await create(w, { product_title: "Aún en producción" }); // sin entregar
    await rejects(dispatch(w.att, "customers.erase", { phone: "+56912345678" }), 409);
    const s = await w.store.readAll();
    assert.ok(s.orders.every((o) => o.customer_name === "Ana Pérez"));
  });

  it("cliente inexistente → 404; teléfono inválido → error de validación", async () => {
    const w = world();
    await rejects(dispatch(w.att, "customers.erase", { phone: "+56900000000" }), 404);
    await assert.rejects(dispatch(w.att, "customers.erase", { phone: "abc" }));
  });
});

describe("utilidades de privacidad", () => {
  it("samePhone ignora formato", () => {
    assert.ok(samePhone("+56 9 1234-5678", "56912345678"));
    assert.ok(!samePhone("+56912345678", "+56912345679"));
    assert.ok(!samePhone("", ""));
  });
  it("erasedPhone da solo dígitos válidos y distintos", () => {
    const a = erasedPhone(randomUUID), b = erasedPhone(randomUUID);
    assert.match(a, /^[0-9]{12}$/);
    assert.notEqual(a, b);
  });
  it("listCustomers agrupa por teléfono, cuenta pedidos en curso y omite a los anonimizados", async () => {
    const w = world();
    await deliver(w, await create(w));
    await create(w, { product_title: "Otro" });
    await create(w, { customer_name: "Luis", customer_phone: "+56988887777" });
    const s = await w.store.readAll();
    const list = listCustomers(s.orders);
    assert.equal(list.length, 2);
    const ana = list.find((c) => c.name === "Ana Pérez")!;
    assert.deepEqual([ana.orders, ana.open], [2, 1]);
  });
  it("overRetention: solo sin pedidos en curso y pasado el plazo", () => {
    const c = { phone: "1", name: "x", orders: 1, open: 0, lastDelivery: "2024-01-10T00:00:00Z" };
    assert.ok(overRetention(c, new Date("2026-12-12"), 24));
    assert.ok(!overRetention({ ...c, lastDelivery: "2026-06-01T00:00:00Z" }, new Date("2026-12-12"), 24));
    assert.ok(!overRetention({ ...c, open: 1 }, new Date("2026-12-12"), 24));
  });
  it("buildCustomerExport incluye pedidos y notas de esa persona, sin URLs de fotos", async () => {
    const w = world();
    const id = await create(w, {}, true);
    await create(w, { customer_name: "Luis", customer_phone: "+56988887777" });
    await dispatch(w.att, "notes.add", { orderId: id, message: "hola" });
    const s = await w.store.readAll();
    const ex = buildCustomerExport(s.orders, s.notes, "+56912345678", FIXED);
    assert.equal(ex.cliente.nombre, "Ana Pérez");
    assert.equal(ex.pedidos.length, 1);
    assert.equal(ex.pedidos[0].foto_de_referencia, true);
    assert.equal(ex.notas_internas.length, 1);
    assert.ok(!JSON.stringify(ex).includes("data:image"));
    assert.ok(!JSON.stringify(ex).includes("Luis"));
  });
});
