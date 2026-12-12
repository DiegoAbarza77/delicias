import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { catalogSchema, expenseSchema, firstError, noteSchema, orderSchema, shoppingSchema } from "../src/lib/schemas.ts";

const valid = {
  customer_name: "  María  ", customer_phone: "+56 9 1234 5678", delivery_at: "2026-12-12T15:00:00.000Z",
  delivery_type: "pickup", delivery_address: "", delivery_fee: 0, product_title: "Torta", portions: "",
  flavor_details: "Vainilla", dedication_text: "", allergies_notes: "", description: "", observations: "", reference_image_url: null,
  total_price: 30000, deposit_paid: 10000,
};
const bad = (o: object, msg?: RegExp) => {
  const r = orderSchema.safeParse({ ...valid, ...o });
  assert.equal(r.success, false);
  if (msg && !r.success) assert.match(r.error.issues[0].message, msg);
};

describe("orderSchema", () => {
  it("acepta un pedido válido, recorta espacios y vacíos pasan a null", () => {
    const r = orderSchema.parse(valid);
    assert.equal(r.customer_name, "María");
    assert.equal(r.portions, null);
    assert.equal(r.delivery_address, null);
    assert.equal(r.flavor_details, "Vainilla");
  });
  it("rechaza nombre vacío o solo espacios", () => { bad({ customer_name: "" }); bad({ customer_name: "   " }); });
  it("rechaza producto vacío", () => bad({ product_title: "" }));
  it("rechaza teléfonos inválidos", () => { bad({ customer_phone: "abc" }); bad({ customer_phone: "123" }); bad({ customer_phone: "<script>" }); });
  it("rechaza fecha inválida", () => bad({ delivery_at: "no-es-fecha" }));
  it("rechaza modalidad desconocida", () => bad({ delivery_type: "drone" }));
  it("rechaza montos negativos, decimales y gigantes", () => {
    bad({ total_price: -1 });
    bad({ total_price: 30000.5 }, /enteros/); // la seña (10000) no es el motivo del rechazo
    bad({ delivery_fee: 0.5 }, /enteros/);
    bad({ deposit_paid: 100.5 }, /enteros/);
    bad({ total_price: 1e12 });
    bad({ delivery_fee: -5 });
    bad({ total_price: "30000" as unknown as number });
    bad({ total_price: Number.NaN });
  });
  it("rechaza una seña mayor que total + envío", () => {
    bad({ deposit_paid: 30001 }, /seña/i);
    assert.equal(orderSchema.safeParse({ ...valid, delivery_fee: 3000, deposit_paid: 33000 }).success, true);
  });
  it("respeta los largos máximos", () => {
    bad({ product_title: "x".repeat(121) });
    bad({ dedication_text: "x".repeat(201) });
    bad({ customer_name: "x".repeat(81) });
  });
  it("descripción y observaciones: opcionales, se recortan, vacío pasa a null, máximo 500", () => {
    const r = orderSchema.parse({ ...valid, description: "  Torta rosada  ", observations: "   " });
    assert.equal(r.description, "Torta rosada");
    assert.equal(r.observations, null);
    assert.equal(orderSchema.parse({ ...valid, description: "x".repeat(500) }).description?.length, 500);
    bad({ description: "x".repeat(501) });
    bad({ observations: "x".repeat(501) });
  });
  it("el texto con HTML/SQL se guarda como texto (se escapa al mostrar, nunca se interpreta)", () => {
    const r = orderSchema.parse({ ...valid, dedication_text: `<img src=x onerror=alert(1)>'; DROP TABLE orders;--` });
    assert.equal(r.dedication_text, `<img src=x onerror=alert(1)>'; DROP TABLE orders;--`);
  });
});

describe("otros esquemas", () => {
  it("nota: rechaza vacía y de más de 500", () => {
    assert.equal(noteSchema.safeParse("   ").success, false);
    assert.equal(noteSchema.safeParse("x".repeat(501)).success, false);
    assert.equal(noteSchema.parse("  hola  "), "hola");
  });
  it("faltante: urgencia solo urgent|week", () => {
    const ok = { item_name: "Crema", quantity: "2 L", urgency: "urgent", related_order_id: null };
    assert.equal(shoppingSchema.safeParse(ok).success, true);
    assert.equal(shoppingSchema.safeParse({ ...ok, urgency: "ya" }).success, false);
    assert.equal(shoppingSchema.safeParse({ ...ok, item_name: "" }).success, false);
  });
  it("gasto: monto debe ser entero > 0", () => {
    assert.equal(expenseSchema.safeParse({ description: "Gas", amount: 0 }).success, false);
    assert.equal(expenseSchema.safeParse({ description: "Gas", amount: -5 }).success, false);
    assert.equal(expenseSchema.safeParse({ description: "Gas", amount: 1.5 }).success, false);
    assert.equal(expenseSchema.safeParse({ description: "Gas", amount: 4500 }).success, true);
  });
  it("catálogo: nombre obligatorio y precio entero ≥ 0", () => {
    assert.equal(catalogSchema.safeParse({ name: "", default_price: 1, default_details: null }).success, false);
    assert.equal(catalogSchema.safeParse({ name: "Torta", default_price: -1, default_details: null }).success, false);
    assert.equal(catalogSchema.safeParse({ name: "Torta", default_price: 0, default_details: null }).success, true);
  });
  it("firstError devuelve mensajes legibles y no filtra detalles internos", () => {
    const r = orderSchema.safeParse({ ...valid, customer_name: "" });
    assert.equal(r.success, false);
    if (!r.success) assert.equal(typeof firstError(r.error), "string");
    assert.equal(firstError("cualquier cosa"), "Ocurrió un error");
  });
});

describe("compatibilidad con clientes anteriores", () => {
  it("un pedido sin descripción ni observaciones (versión anterior) sigue siendo válido y queda con null", () => {
    const { description: _d, observations: _o, ...sinCampos } = valid;
    const r = orderSchema.parse(sinCampos);
    assert.equal(r.description, null);
    assert.equal(r.observations, null);
  });
});
