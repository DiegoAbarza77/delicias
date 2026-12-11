import type { DataState, Order, OrderStatus } from "./types";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  new: "Nuevo",
  preparing: "En preparación",
  decorating: "Decorando",
  ready: "Listo",
  delivered: "Entregado",
};

export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  new: "preparing",
  preparing: "decorating",
  decorating: "ready",
};

/** Saldo pendiente de un pedido (enteros). */
export function balanceOf(o: Order): number {
  if (o.balance_paid_at_delivery) return 0;
  return Math.max(0, o.total_price + o.delivery_fee - o.deposit_paid);
}

export function computeAccounts(s: DataState) {
  let collected = 0;
  let pending = 0;
  for (const o of s.orders) {
    collected += o.deposit_paid;
    if (o.balance_paid_at_delivery) collected += Math.max(0, o.total_price + o.delivery_fee - o.deposit_paid);
    else pending += balanceOf(o);
  }
  const spent = s.expenses.reduce((a, e) => a + e.amount, 0);
  return { collected, pending, spent, net: collected - spent };
}

export type Bucket = "today" | "tomorrow" | "week" | "later";

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function bucketOf(iso: string, now = new Date()): Bucket {
  const diff = Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / 86_400_000);
  if (diff <= 0) return "today"; // incluye atrasados
  if (diff === 1) return "tomorrow";
  if (diff <= 7) return "week";
  return "later";
}

export const byDelivery = (a: Order, b: Order) => Date.parse(a.delivery_at) - Date.parse(b.delivery_at);
