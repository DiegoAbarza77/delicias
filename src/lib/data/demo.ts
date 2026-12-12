import { catalogSchema, expenseSchema, noteSchema, orderSchema, shoppingSchema } from "../schemas";
import type { DataState, Order, OrderInput } from "../types";
import type { DataSource } from "./contracts";
import { createSeed } from "./seed";
import { anonymizeOrder, erasedPhone, hasOpenOrders, samePhone } from "../privacy";
import { makeUid } from "../uid";

// Modo Demo: todo vive en localStorage de ESTE navegador. Nunca toca Supabase.
const KEY = "pp_demo_data_v2";
const EMPTY: DataState = { ready: false, orders: [], notes: [], shopping: [], catalog: [], expenses: [] };

let state: DataState = EMPTY;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function isValid(x: unknown): x is DataState {
  const s = x as DataState;
  return !!s && ["orders", "notes", "shopping", "catalog", "expenses"].every((k) => Array.isArray((s as never)[k]));
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    state = isValid(parsed) ? { ...parsed, ready: true } : createSeed();
  } catch {
    state = createSeed();
  }
}

function commit(next: DataState) {
  const prev = state;
  state = { ...next, ready: true };
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    state = prev;
    throw new Error("No hay espacio en el navegador. Usa fotos más pequeñas o reinicia la demo.");
  }
  emit();
}

const now = () => new Date().toISOString();
const uid = () => makeUid();
const patchOrder = (id: string, fn: (o: Order) => Order): Order[] =>
  state.orders.map((o) => (o.id === id ? { ...fn(o), updated_at: now() } : o));

const contentKeys: (keyof OrderInput)[] = [
  "customer_name", "customer_phone", "delivery_at", "delivery_type", "delivery_address", "product_title",
  "portions", "flavor_details", "dedication_text", "allergies_notes", "description", "observations", "reference_image_url",
];

export const demoSource: DataSource = {
  subscribe(l) {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) {
        loaded = false;
        load();
        emit();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot() {
    load();
    return state;
  },
  getServerSnapshot: () => EMPTY,
  reset() {
    commit(createSeed());
  },

  orders: {
    async create(input) {
      const data = orderSchema.parse(input);
      const order: Order = {
        ...data, id: uid(), finished_image_url: null, status: "new",
        balance_paid_at_delivery: false, modified_since_chef_seen: false, created_at: now(), updated_at: now(),
      };
      commit({ ...state, orders: [...state.orders, order] });
      return order;
    },
    async update(id, input) {
      const data = orderSchema.parse(input);
      commit({
        ...state,
        orders: patchOrder(id, (o) => {
          const changed = contentKeys.some((k) => o[k] !== data[k]);
          // Si Atención cambió algo que Cocina debe saber, se destaca en Cocina.
          return { ...o, ...data, modified_since_chef_seen: o.modified_since_chef_seen || (changed && o.status !== "delivered") };
        }),
      });
    },
    async setStatus(id, status) {
      commit({ ...state, orders: patchOrder(id, (o) => ({ ...o, status })) });
    },
    async acknowledgeModified(id) {
      commit({ ...state, orders: patchOrder(id, (o) => ({ ...o, modified_since_chef_seen: false })) });
    },
    async setFinishedImage(id, url) {
      commit({ ...state, orders: patchOrder(id, (o) => ({ ...o, finished_image_url: url })) });
    },
    async markDelivered(id) {
      commit({ ...state, orders: patchOrder(id, (o) => ({ ...o, status: "delivered", balance_paid_at_delivery: true })) });
    },
    async remove(id) {
      commit({
        ...state,
        orders: state.orders.filter((o) => o.id !== id),
        notes: state.notes.filter((n) => n.order_id !== id),
        shopping: state.shopping.map((s) => (s.related_order_id === id ? { ...s, related_order_id: null } : s)),
      });
    },
  },

  notes: {
    async add(orderId, role, message) {
      const msg = noteSchema.parse(message);
      commit({
        ...state,
        notes: [...state.notes, { id: uid(), order_id: orderId, author_role: role, message: msg, is_read: false, created_at: now() }],
      });
    },
    async markReadFor(orderId, reader) {
      if (!state.notes.some((n) => n.order_id === orderId && n.author_role !== reader && !n.is_read)) return;
      commit({
        ...state,
        notes: state.notes.map((n) => (n.order_id === orderId && n.author_role !== reader ? { ...n, is_read: true } : n)),
      });
    },
  },

  shopping: {
    async add(input) {
      const data = shoppingSchema.parse(input);
      commit({
        ...state,
        shopping: [...state.shopping, { ...data, id: uid(), status: "pending", cost: null, created_at: now(), bought_at: null }],
      });
    },
    async markBought(id, cost) {
      const item = state.shopping.find((s) => s.id === id);
      if (!item) return;
      const amount = cost ?? 0;
      const expenses =
        amount > 0
          ? [...state.expenses, { id: uid(), description: item.item_name, amount: expenseSchema.parse({ description: item.item_name, amount }).amount, shopping_item_id: id, expense_date: now().slice(0, 10), created_at: now() }]
          : state.expenses;
      commit({
        ...state,
        expenses,
        shopping: state.shopping.map((s) => (s.id === id ? { ...s, status: "bought", cost: cost ?? null, bought_at: now() } : s)),
      });
    },
    async remove(id) {
      commit({ ...state, shopping: state.shopping.filter((s) => s.id !== id) });
    },
  },

  catalog: {
    async add(input) {
      const data = catalogSchema.parse(input);
      commit({ ...state, catalog: [...state.catalog, { ...data, id: uid(), is_active: true, created_at: now() }] });
    },
    async update(id, input) {
      const data = catalogSchema.parse(input);
      commit({ ...state, catalog: state.catalog.map((c) => (c.id === id ? { ...c, ...data } : c)) });
    },
    async setActive(id, active) {
      commit({ ...state, catalog: state.catalog.map((c) => (c.id === id ? { ...c, is_active: active } : c)) });
    },
  },

  customers: {
    async erase(phone) {
      const mine = state.orders.filter((o) => samePhone(o.customer_phone, phone));
      if (mine.length === 0) throw new Error("Cliente no encontrado");
      if (hasOpenOrders(mine)) throw new Error("Tiene pedidos en curso: entrégalos o elimínalos antes de borrar sus datos");
      const ph = erasedPhone(uid);
      const ids = new Set(mine.map((o) => o.id));
      commit({
        ...state,
        orders: state.orders.map((o) => (ids.has(o.id) ? anonymizeOrder(o, ph) : o)),
        notes: state.notes.filter((n) => !ids.has(n.order_id)),
      });
    },
  },

  expenses: {
    async add(input) {
      const data = expenseSchema.parse(input);
      commit({
        ...state,
        expenses: [...state.expenses, { ...data, id: uid(), shopping_item_id: null, expense_date: now().slice(0, 10), created_at: now() }],
      });
    },
    async remove(id) {
      commit({ ...state, expenses: state.expenses.filter((e) => e.id !== id) });
    },
  },
};
