import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NEXT_STATUS, balanceOf, bucketOf, byDelivery, computeAccounts } from "../src/lib/domain.ts";
import type { DataState, Order } from "../src/lib/types.ts";

function order(p: Partial<Order> = {}): Order {
  return {
    id: "o", customer_name: "Ana", customer_phone: "+56912345678", delivery_at: "2026-12-11T15:00:00",
    delivery_type: "pickup", delivery_address: null, delivery_fee: 0, product_title: "Torta", portions: null,
    flavor_details: null, dedication_text: null, allergies_notes: null, description: null, observations: null, reference_image_url: null,
    finished_image_url: null, status: "new", total_price: 30000, deposit_paid: 10000,
    balance_paid_at_delivery: false, modified_since_chef_seen: false, created_at: "", updated_at: "", ...p,
  };
}
const state = (orders: Order[], expenses: { amount: number }[] = []): DataState =>
  ({ ready: true, orders, notes: [], shopping: [], catalog: [], expenses: expenses as DataState["expenses"] });

describe("balanceOf (saldo pendiente)", () => {
  it("total - seña", () => assert.equal(balanceOf(order()), 20000));
  it("incluye el costo de envío", () => assert.equal(balanceOf(order({ delivery_fee: 3000 })), 23000));
  it("es 0 si el saldo ya se cobró al entregar", () => assert.equal(balanceOf(order({ balance_paid_at_delivery: true })), 0));
  it("nunca es negativo", () => assert.equal(balanceOf(order({ deposit_paid: 99999 })), 0));
  it("seña igual al total deja saldo 0", () => assert.equal(balanceOf(order({ deposit_paid: 30000 })), 0));
});

describe("computeAccounts (Mis Cuentas)", () => {
  it("sin datos todo es 0", () => assert.deepEqual(computeAccounts(state([])), { collected: 0, pending: 0, spent: 0, net: 0 }));

  it("pedido pendiente: cobrado = seña, pendiente = saldo", () => {
    const a = computeAccounts(state([order()]));
    assert.deepEqual(a, { collected: 10000, pending: 20000, spent: 0, net: 10000 });
  });

  it("pedido entregado y cobrado: cobrado = total, pendiente = 0", () => {
    const a = computeAccounts(state([order({ status: "delivered", balance_paid_at_delivery: true, delivery_fee: 3000 })]));
    assert.equal(a.collected, 33000);
    assert.equal(a.pending, 0);
  });

  it("suma varios pedidos y descuenta gastos en el balance", () => {
    const a = computeAccounts(
      state(
        [order(), order({ id: "2", total_price: 20000, deposit_paid: 20000 }), order({ id: "3", status: "delivered", balance_paid_at_delivery: true })],
        [{ amount: 5000 }, { amount: 2500 }],
      ),
    );
    assert.equal(a.collected, 10000 + 20000 + 30000);
    assert.equal(a.pending, 20000);
    assert.equal(a.spent, 7500);
    assert.equal(a.net, 60000 - 7500);
  });

  it("el balance puede ser negativo si se gasta más de lo cobrado", () => {
    assert.equal(computeAccounts(state([], [{ amount: 1000 }])).net, -1000);
  });

  it("usa solo enteros (sin errores de coma flotante)", () => {
    const a = computeAccounts(state([order({ total_price: 19990, deposit_paid: 9995 })], [{ amount: 3333 }]));
    assert.ok(Number.isInteger(a.collected) && Number.isInteger(a.pending) && Number.isInteger(a.net));
  });
});

describe("bucketOf (Hoy / Mañana / Próximos)", () => {
  const now = new Date(2026, 11, 11, 10, 0); // 11-dic-2026 10:00 local
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, 11 + d, h, m).toISOString();

  it("hoy a primera y última hora", () => {
    assert.equal(bucketOf(at(0, 0, 1), now), "today");
    assert.equal(bucketOf(at(0, 23, 59), now), "today");
  });
  it("un pedido atrasado sigue en Hoy (no desaparece)", () => assert.equal(bucketOf(at(-2, 9), now), "today"));
  it("mañana desde las 00:01", () => assert.equal(bucketOf(at(1, 0, 1), now), "tomorrow"));
  it("entre 2 y 7 días es semana", () => {
    assert.equal(bucketOf(at(2, 12), now), "week");
    assert.equal(bucketOf(at(7, 12), now), "week");
  });
  it("más de 7 días es later", () => assert.equal(bucketOf(at(8, 12), now), "later"));
});

describe("orden y estados", () => {
  it("byDelivery ordena por fecha de entrega ascendente", () => {
    const list = [order({ id: "c", delivery_at: "2026-12-13T10:00:00" }), order({ id: "a", delivery_at: "2026-12-11T10:00:00" }), order({ id: "b", delivery_at: "2026-12-12T10:00:00" })];
    assert.deepEqual(list.sort(byDelivery).map((o) => o.id), ["a", "b", "c"]);
  });
  it("Cocina avanza new → preparing → decorating → ready", () => {
    assert.equal(NEXT_STATUS.new, "preparing");
    assert.equal(NEXT_STATUS.preparing, "decorating");
    assert.equal(NEXT_STATUS.decorating, "ready");
  });
  it("Cocina NO puede marcar Entregado (solo Atención)", () => {
    assert.equal(NEXT_STATUS.ready, undefined);
    assert.equal(NEXT_STATUS.delivered, undefined);
    assert.ok(!Object.values(NEXT_STATUS).includes("delivered"));
  });
});
