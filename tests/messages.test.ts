import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { confirmMsg, readyMsg } from "../src/lib/messages.ts";
import type { Order } from "../src/lib/types.ts";

const base: Order = {
  id: "o1", customer_name: "Ana", customer_phone: "+56912345678",
  delivery_at: "2026-12-14T18:30:00.000Z", delivery_type: "delivery", delivery_address: "Av. Siempre Viva 742",
  delivery_fee: 3000, product_title: "Torta de cumpleaños 2 pisos", portions: "20 porciones",
  flavor_details: "Chocolate con frambuesa", dedication_text: "Feliz cumple Sofi", allergies_notes: "Sin nueces",
  description: "Temática unicornio", observations: "Llamar al llegar", reference_image_url: null, finished_image_url: null,
  status: "new", total_price: 40000, deposit_paid: 20000, balance_paid_at_delivery: false,
  modified_since_chef_seen: false, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z",
};

describe("mensajes de WhatsApp", () => {
  it("la confirmación lleva todos los detalles y el desglose de pago", () => {
    const m = confirmMsg(base);
    for (const t of ["Ana", "Torta de cumpleaños 2 pisos", "20 porciones", "Chocolate con frambuesa", '"Feliz cumple Sofi"',
      "Sin nueces", "Temática unicornio", "Llamar al llegar", "delivery", "Av. Siempre Viva 742", "hrs"]) assert.ok(m.includes(t), t);
    assert.match(m, /Envío: \$\s?3\.000/);
    assert.match(m, /Total: \$\s?43\.000/);
    assert.match(m, /Seña recibida: \$\s?20\.000/);
    assert.match(m, /Saldo a pagar: \$\s?23\.000/);
  });

  it("omite las líneas sin dato y no muestra envío ni dirección en retiro", () => {
    const m = confirmMsg({ ...base, delivery_type: "pickup", delivery_fee: 0, delivery_address: null, portions: null,
      flavor_details: null, dedication_text: null, allergies_notes: "  ", description: null, observations: null });
    for (const t of ["Porciones", "Sabores", "Dedicatoria", "Alergias", "Descripción", "Observaciones", "Envío", "Dirección"]) assert.ok(!m.includes(t), t);
    assert.ok(m.includes("retiro en local"));
  });

  it("pedido pagado completo: saldo cero y aviso de pagado", () => {
    const m = readyMsg({ ...base, balance_paid_at_delivery: true });
    assert.match(m, /pagado completo/);
    assert.ok(!m.includes("Saldo a pagar al"));
  });

  it("aviso de listo: delivery vs retiro y saldo", () => {
    assert.match(readyMsg(base), /Te lo llevamos/);
    assert.match(readyMsg(base), /Saldo a pagar al recibirlo: \$\s?23\.000/);
    assert.match(readyMsg({ ...base, delivery_type: "pickup", delivery_fee: 0 }), /Puedes retirarlo/);
  });
});

describe("enlace al aviso de privacidad", () => {
  it("no aparece si no hay NEXT_PUBLIC_SITE_URL", () => {
    assert.ok(!confirmMsg(base).includes("/privacidad"));
  });
});
