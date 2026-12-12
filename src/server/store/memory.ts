import type { CatalogProduct, DataState, Order, ShoppingItem } from "../../lib/types.ts";
import type { AttemptRecord, SessionRecord, Store } from "./types.ts";

const clone = <T>(v: T): T => structuredClone(v);

/** Almacenamiento en memoria: para desarrollo local y pruebas. Se pierde al reiniciar el servidor. */
export function createMemoryStore(): Store {
  const orders = new Map<string, Order>();
  const shopping = new Map<string, ShoppingItem>();
  const catalog = new Map<string, CatalogProduct>();
  const data: Omit<DataState, "ready" | "orders" | "shopping" | "catalog"> = { notes: [], expenses: [] };
  const sessions = new Map<string, SessionRecord>();
  const attempts = new Map<string, AttemptRecord>();

  return {
    async readAll() {
      return clone({
        ready: true,
        orders: [...orders.values()],
        notes: data.notes,
        shopping: [...shopping.values()],
        catalog: [...catalog.values()],
        expenses: data.expenses,
      });
    },
    async getOrder(id) { return orders.has(id) ? clone(orders.get(id)!) : null; },
    async putOrder(o) { orders.set(o.id, clone(o)); },
    async deleteOrder(id) {
      orders.delete(id);
      data.notes = data.notes.filter((n) => n.order_id !== id);
      for (const [k, s] of shopping) if (s.related_order_id === id) shopping.set(k, { ...s, related_order_id: null });
    },

    async deleteNotes(orderId) { data.notes = data.notes.filter((n) => n.order_id !== orderId); },
    async deleteCustomer() {},

    async addNote(n) { data.notes.push(clone(n)); },
    async markNotesRead(orderId, reader) {
      data.notes = data.notes.map((n) => (n.order_id === orderId && n.author_role !== reader ? { ...n, is_read: true } : n));
    },

    async getShopping(id) { return shopping.has(id) ? clone(shopping.get(id)!) : null; },
    async putShopping(i) { shopping.set(i.id, clone(i)); },
    async deleteShopping(id) { shopping.delete(id); },

    async getCatalog(id) { return catalog.has(id) ? clone(catalog.get(id)!) : null; },
    async putCatalog(c) { catalog.set(c.id, clone(c)); },

    async addExpense(e) { data.expenses.push(clone(e)); },
    async deleteExpense(id) { data.expenses = data.expenses.filter((e) => e.id !== id); },

    // En memoria la "referencia" es la propia imagen (data URL); sirve para mostrarla directamente.
    async saveImage(_kind, _orderId, bytes) {
      return `data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`;
    },
    async deleteImage() {},

    async createSession(s) { sessions.set(s.id_hash, clone(s)); },
    async getSession(h) { return sessions.has(h) ? clone(sessions.get(h)!) : null; },
    async touchSession(h, at) {
      const s = sessions.get(h);
      if (s) sessions.set(h, { ...s, last_seen_at: at });
    },
    async revokeSession(h, at) {
      const s = sessions.get(h);
      if (s) sessions.set(h, { ...s, revoked_at: at });
    },

    async getAttempt(k) { return attempts.has(k) ? clone(attempts.get(k)!) : null; },
    async putAttempt(r) { attempts.set(r.key, clone(r)); },
    async deleteAttempt(k) { attempts.delete(k); },

    async notifyChanged() {},
  };
}
