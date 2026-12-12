import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CatalogProduct, DataState, Expense, Order, OrderNote, ShoppingItem } from "../../lib/types.ts";
import type { AppConfig } from "../config.ts";
import type { AttemptRecord, ImageKind, SessionRecord, Store } from "./types.ts";

// SIN VERIFICAR contra un proyecto real de Supabase (aún no existe). Las reglas de negocio se prueban
// con MemoryStore; este archivo solo traduce primitivas a tablas. Ver docs/SUPABASE_SETUP.md.

const BUCKET: Record<ImageKind, string> = { reference: "order-references", finished: "finished-cakes" };
const SIGNED_TTL_S = 3600;
const URL_CACHE_MS = 30 * 60 * 1000; // se reutiliza la URL firmada para que las fotos no se recarguen en cada sincronización

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function check<T>(res: { data: T; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`supabase ${what}: ${res.error.message}`); // el detalle solo va al registro del servidor
  return res.data;
}

function orderFromRow(r: Row): Order {
  return {
    id: r.id,
    customer_name: r.customers?.name ?? "",
    customer_phone: r.customers?.phone ?? "",
    delivery_at: new Date(r.delivery_at).toISOString(),
    delivery_type: r.delivery_type,
    delivery_address: r.delivery_address,
    delivery_fee: r.delivery_fee,
    product_title: r.product_title,
    portions: r.portions,
    flavor_details: r.flavor_details,
    dedication_text: r.dedication_text,
    allergies_notes: r.allergies_notes,
    description: r.description ?? null,
    observations: r.observations ?? null,
    reference_image_url: r.reference_image_path,
    finished_image_url: r.finished_image_path,
    status: r.status,
    total_price: r.total_price,
    deposit_paid: r.deposit_paid,
    balance_paid_at_delivery: r.balance_paid_at_delivery,
    modified_since_chef_seen: r.modified_since_chef_seen,
    created_at: new Date(r.created_at).toISOString(),
    updated_at: new Date(r.updated_at).toISOString(),
  };
}

export function createSupabaseStore(config: AppConfig): Store {
  const url = config.supabaseUrl!;
  const key = config.serviceRoleKey!;
  const db: SupabaseClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const urlCache = new Map<string, { url: string; at: number }>();

  async function sign(kind: ImageKind, paths: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const now = Date.now();
    const missing: string[] = [];
    for (const p of paths) {
      const hit = urlCache.get(`${kind}:${p}`);
      if (hit && now - hit.at < URL_CACHE_MS) out.set(p, hit.url);
      else missing.push(p);
    }
    if (missing.length) {
      const res = check(await db.storage.from(BUCKET[kind]).createSignedUrls(missing, SIGNED_TTL_S), "sign");
      for (const r of res ?? []) {
        if (r.path && r.signedUrl) {
          out.set(r.path, r.signedUrl);
          urlCache.set(`${kind}:${r.path}`, { url: r.signedUrl, at: now });
        }
      }
    }
    return out;
  }

  const store: Store = {
    async readAll() {
      const [o, n, s, c, e] = await Promise.all([
        db.from("orders").select("*, customers(name, phone)").order("delivery_at"),
        db.from("order_notes").select("*").order("created_at"),
        db.from("shopping_items").select("*").order("created_at"),
        db.from("catalog_products").select("*").order("created_at"),
        db.from("expenses").select("*").order("created_at"),
      ]);
      const orders = (check(o, "orders") as Row[]).map(orderFromRow);
      const refs = await sign("reference", orders.map((x) => x.reference_image_url).filter((x): x is string => !!x));
      const fins = await sign("finished", orders.map((x) => x.finished_image_url).filter((x): x is string => !!x));
      for (const ord of orders) {
        ord.reference_image_url = ord.reference_image_url ? (refs.get(ord.reference_image_url) ?? null) : null;
        ord.finished_image_url = ord.finished_image_url ? (fins.get(ord.finished_image_url) ?? null) : null;
      }
      return {
        ready: true,
        orders,
        notes: check(n, "notes") as OrderNote[],
        shopping: check(s, "shopping") as ShoppingItem[],
        catalog: check(c, "catalog") as CatalogProduct[],
        expenses: check(e, "expenses") as Expense[],
      } satisfies DataState;
    },

    async getOrder(id) {
      const r = check(await db.from("orders").select("*, customers(name, phone)").eq("id", id).maybeSingle(), "getOrder");
      return r ? orderFromRow(r as Row) : null;
    },
    async putOrder(o) {
      const cust = check(
        await db.from("customers").upsert({ name: o.customer_name, phone: o.customer_phone }, { onConflict: "phone" }).select("id").single(),
        "customer",
      ) as Row;
      check(
        await db.from("orders").upsert({
          id: o.id,
          customer_id: cust.id,
          delivery_at: o.delivery_at,
          delivery_type: o.delivery_type,
          delivery_address: o.delivery_address,
          delivery_fee: o.delivery_fee,
          product_title: o.product_title,
          portions: o.portions,
          flavor_details: o.flavor_details,
          dedication_text: o.dedication_text,
          allergies_notes: o.allergies_notes,
          description: o.description,
          observations: o.observations,
          reference_image_path: o.reference_image_url,
          finished_image_path: o.finished_image_url,
          status: o.status,
          total_price: o.total_price,
          deposit_paid: o.deposit_paid,
          balance_paid_at_delivery: o.balance_paid_at_delivery,
          modified_since_chef_seen: o.modified_since_chef_seen,
        }),
        "putOrder",
      );
    },
    async deleteOrder(id) {
      check(await db.from("orders").delete().eq("id", id), "deleteOrder");
    },

    async deleteNotes(orderId) {
      check(await db.from("order_notes").delete().eq("order_id", orderId), "deleteNotes");
    },
    async deleteCustomer(phone) {
      check(await db.from("customers").delete().eq("phone", phone), "deleteCustomer");
    },

    async addNote(n) {
      check(await db.from("order_notes").insert(n), "addNote");
    },
    async markNotesRead(orderId, reader) {
      check(await db.from("order_notes").update({ is_read: true }).eq("order_id", orderId).neq("author_role", reader).eq("is_read", false), "markNotesRead");
    },

    async getShopping(id) {
      return check(await db.from("shopping_items").select("*").eq("id", id).maybeSingle(), "getShopping") as ShoppingItem | null;
    },
    async putShopping(i) {
      check(await db.from("shopping_items").upsert(i), "putShopping");
    },
    async deleteShopping(id) {
      check(await db.from("shopping_items").delete().eq("id", id), "deleteShopping");
    },

    async getCatalog(id) {
      return check(await db.from("catalog_products").select("*").eq("id", id).maybeSingle(), "getCatalog") as CatalogProduct | null;
    },
    async putCatalog(c) {
      check(await db.from("catalog_products").upsert(c), "putCatalog");
    },

    async addExpense(e) {
      check(await db.from("expenses").insert(e), "addExpense");
    },
    async deleteExpense(id) {
      check(await db.from("expenses").delete().eq("id", id), "deleteExpense");
    },

    async saveImage(kind, orderId, bytes) {
      const path = `${orderId}/${crypto.randomUUID()}.jpg`;
      check(await db.storage.from(BUCKET[kind]).upload(path, bytes, { contentType: "image/jpeg", upsert: false }), "upload");
      return path;
    },
    async deleteImage(kind, ref) {
      await db.storage.from(BUCKET[kind]).remove([ref]); // mejor esfuerzo: un huérfano no debe romper la operación
      urlCache.delete(`${kind}:${ref}`);
    },

    async createSession(s) {
      check(await db.from("sessions").insert(s), "createSession");
    },
    async getSession(h) {
      return check(await db.from("sessions").select("*").eq("id_hash", h).maybeSingle(), "getSession") as SessionRecord | null;
    },
    async touchSession(h, at) {
      check(await db.from("sessions").update({ last_seen_at: at }).eq("id_hash", h), "touchSession");
    },
    async revokeSession(h, at) {
      check(await db.from("sessions").update({ revoked_at: at }).eq("id_hash", h), "revokeSession");
    },

    async getAttempt(k) {
      return check(await db.from("auth_attempts").select("*").eq("key", k).maybeSingle(), "getAttempt") as AttemptRecord | null;
    },
    async putAttempt(r) {
      check(await db.from("auth_attempts").upsert(r, { onConflict: "key" }), "putAttempt");
    },
    async deleteAttempt(k) {
      check(await db.from("auth_attempts").delete().eq("key", k), "deleteAttempt");
    },

    // Aviso sin datos por Realtime (broadcast vía REST). Mejor esfuerzo: si falla, las pantallas se
    // sincronizan igual por la consulta periódica.
    async notifyChanged() {
      try {
        await fetch(`${url}/realtime/v1/api/broadcast`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
          body: JSON.stringify({ messages: [{ topic: "pp-changes", event: "changed", payload: {}, private: false }] }),
          signal: AbortSignal.timeout(2000),
        });
      } catch {}
    },
  };
  return store;
}
