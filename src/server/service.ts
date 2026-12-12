import { z } from "zod";
import { NEXT_STATUS } from "../lib/domain.ts";
import { anonymizeOrder, erasedPhone, hasOpenOrders, samePhone } from "../lib/privacy.ts";
import { catalogSchema, expenseSchema, noteSchema, orderDataSchema, shoppingSchema } from "../lib/schemas.ts";
import type { DataState, Order, OrderStatus, Role } from "../lib/types.ts";
import { AppError } from "./errors.ts";
import type { Store } from "./store/types.ts";

// ÚNICO punto de autorización y de reglas de negocio del servidor.
// El cliente solo dice QUÉ quiere hacer; aquí se decide si puede y qué ocurre.

export interface Ctx {
  store: Store;
  role: Role;
  uid: () => string;
  now: () => Date;
}

const TIMEZONE = "America/Santiago";
const MAX_MONEY = 100_000_000;
const MAX_IMAGE_BYTES = 1_500_000;
const localDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE }).format(d); // YYYY-MM-DD

export const normalizePhone = (p: string) => (p.trim().startsWith("+") ? "+" : "") + p.replace(/\D/g, "");

function decodeJpegDataUrl(url: string): Uint8Array {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
  if (!m) throw new AppError(400, "Imagen inválida");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > MAX_IMAGE_BYTES) throw new AppError(413, "La foto pesa demasiado");
  // Se verifica el contenido real (firma JPEG), no solo lo que dice el encabezado.
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new AppError(400, "Imagen inválida");
  return buf;
}

/** Si guardar el pedido falla después de subir una foto, la foto nueva se borra (no quedan huérfanas). */
async function orCleanup(store: Store, kind: "reference" | "finished", newRef: string | null, save: () => Promise<void>) {
  try {
    await save();
  } catch (e) {
    if (newRef) await store.deleteImage(kind, newRef).catch(() => {});
    throw e;
  }
}

async function need<T>(p: Promise<T | null>, msg = "No encontrado"): Promise<T> {
  const v = await p;
  if (v === null) throw new AppError(404, msg);
  return v;
}

// ---------- esquemas de entrada ----------
const id = z.uuid();
const dataUrl = z.string().max(2_100_000);
const imageChange = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("keep") }),
  z.object({ kind: z.literal("remove") }),
  z.object({ kind: z.literal("set"), dataUrl }),
]);
const orderBody = z.object({ data: orderDataSchema, image: imageChange });
const catalogBody = z.object({ name: catalogSchema.shape.name, default_price: catalogSchema.shape.default_price, default_details: catalogSchema.shape.default_details });

interface Action {
  roles: Role[];
  schema: z.ZodType;
  run: (c: Ctx, input: unknown) => Promise<unknown>;
}
function act<S extends z.ZodType>(roles: Role[], schema: S, run: (c: Ctx, input: z.infer<S>) => Promise<unknown>): Action {
  return { roles, schema, run: (c, i) => run(c, i as z.infer<S>) };
}
const both: Role[] = ["attendance", "chef"];
const att: Role[] = ["attendance"];
const chef: Role[] = ["chef"];

const CONTENT_KEYS = ["customer_name", "customer_phone", "delivery_type", "delivery_address", "product_title", "portions", "flavor_details", "dedication_text", "allergies_notes", "description", "observations"] as const;

export const actions: Record<string, Action> = {
  "orders.create": act(att, orderBody, async (c, { data, image }) => {
    const oid = c.uid();
    const iso = c.now().toISOString();
    const ref = image.kind === "set" ? await c.store.saveImage("reference", oid, decodeJpegDataUrl(image.dataUrl)) : null;
    const order: Order = {
      ...data,
      customer_phone: normalizePhone(data.customer_phone),
      id: oid,
      reference_image_url: ref,
      finished_image_url: null,
      status: "new",
      balance_paid_at_delivery: false,
      modified_since_chef_seen: false,
      created_at: iso,
      updated_at: iso,
    };
    await orCleanup(c.store, "reference", ref, () => c.store.putOrder(order));
    return { id: oid };
  }),

  "orders.update": act(att, z.object({ id, ...orderBody.shape }), async (c, { id: oid, data, image }) => {
    const o = await need(c.store.getOrder(oid), "Pedido no encontrado");
    if (o.status === "delivered") throw new AppError(409, "El pedido ya fue entregado");
    let ref = o.reference_image_url;
    let imageChanged = false;
    if (image.kind === "set") {
      ref = await c.store.saveImage("reference", oid, decodeJpegDataUrl(image.dataUrl));
      imageChanged = true;
    } else if (image.kind === "remove" && ref) {
      ref = null;
      imageChanged = true;
    }
    const phone = normalizePhone(data.customer_phone);
    const next = { ...data, customer_phone: phone };
    const changed =
      imageChanged ||
      // la hora se compara al minuto (el formulario no maneja segundos)
      Math.floor(Date.parse(o.delivery_at) / 60_000) !== Math.floor(Date.parse(data.delivery_at) / 60_000) ||
      CONTENT_KEYS.some((k) => o[k] !== next[k]);
    await orCleanup(c.store, "reference", image.kind === "set" ? ref : null, () =>
      c.store.putOrder({
        ...o,
        ...next,
        reference_image_url: ref,
        // Si Atención cambió algo que Cocina debe saber, se destaca en Cocina.
        modified_since_chef_seen: o.modified_since_chef_seen || changed,
        updated_at: c.now().toISOString(),
      }),
    );
    if (imageChanged && o.reference_image_url) await c.store.deleteImage("reference", o.reference_image_url);
    return {};
  }),

  // Cocina solo puede avanzar un paso por vez (new→preparing→decorating→ready). "Entregado" es de Atención.
  "orders.setStatus": act(chef, z.object({ id, status: z.enum(["new", "preparing", "decorating", "ready", "delivered"]) }), async (c, i) => {
    const o = await need(c.store.getOrder(i.id), "Pedido no encontrado");
    if (NEXT_STATUS[o.status as OrderStatus] !== i.status) throw new AppError(409, "Ese cambio de estado no está permitido");
    await c.store.putOrder({ ...o, status: i.status, updated_at: c.now().toISOString() });
    return {};
  }),

  "orders.acknowledgeModified": act(chef, z.object({ id }), async (c, i) => {
    const o = await need(c.store.getOrder(i.id), "Pedido no encontrado");
    await c.store.putOrder({ ...o, modified_since_chef_seen: false, updated_at: c.now().toISOString() });
    return {};
  }),

  "orders.setFinishedImage": act(chef, z.object({ id, dataUrl }), async (c, i) => {
    const o = await need(c.store.getOrder(i.id), "Pedido no encontrado");
    if (o.status !== "decorating" && o.status !== "ready") throw new AppError(409, "La foto final se sube al decorar o cuando está listo");
    const ref = await c.store.saveImage("finished", o.id, decodeJpegDataUrl(i.dataUrl));
    await orCleanup(c.store, "finished", ref, () => c.store.putOrder({ ...o, finished_image_url: ref, updated_at: c.now().toISOString() }));
    if (o.finished_image_url) await c.store.deleteImage("finished", o.finished_image_url);
    return {};
  }),

  "orders.markDelivered": act(att, z.object({ id }), async (c, i) => {
    const o = await need(c.store.getOrder(i.id), "Pedido no encontrado");
    if (o.status !== "ready") throw new AppError(409, "Solo se puede entregar un pedido que está listo");
    await c.store.putOrder({ ...o, status: "delivered", balance_paid_at_delivery: true, updated_at: c.now().toISOString() });
    return {};
  }),

  "orders.remove": act(att, z.object({ id }), async (c, i) => {
    const o = await need(c.store.getOrder(i.id), "Pedido no encontrado");
    await c.store.deleteOrder(i.id);
    if (o.reference_image_url) await c.store.deleteImage("reference", o.reference_image_url);
    if (o.finished_image_url) await c.store.deleteImage("finished", o.finished_image_url);
    return {};
  }),

  // Derecho de supresión: anonimiza todos los pedidos de una persona (datos personales y fotos) y borra sus mensajes y su ficha.
  // Los montos y fechas se conservan, sin identificar, porque las cuentas del negocio los necesitan.
  "customers.erase": act(att, z.object({ phone: z.string().max(20).regex(/^\+?[0-9 ()-]{7,20}$/, "Teléfono inválido") }), async (c, i) => {
    const all = (await c.store.readAll()).orders.filter((o) => samePhone(o.customer_phone, i.phone));
    if (all.length === 0) throw new AppError(404, "Cliente no encontrado");
    if (hasOpenOrders(all)) throw new AppError(409, "Tiene pedidos en curso: entrégalos o elimínalos antes de borrar sus datos");
    const placeholder = erasedPhone(c.uid);
    const stored = new Set<string>();
    for (const { id: oid } of all) {
      const o = await need(c.store.getOrder(oid), "Pedido no encontrado"); // aquí las fotos son referencias internas
      stored.add(o.customer_phone);
      await c.store.putOrder(anonymizeOrder(o, placeholder)); // primero se reasigna el pedido; solo después se borra lo demás
      await c.store.deleteNotes(oid);
      if (o.reference_image_url) await c.store.deleteImage("reference", o.reference_image_url);
      if (o.finished_image_url) await c.store.deleteImage("finished", o.finished_image_url);
    }
    for (const phone of stored) await c.store.deleteCustomer(phone);
    return { orders: all.length };
  }),

  // El autor SIEMPRE es el rol de la sesión: el cliente no puede escribir "como" el otro.
  "notes.add": act(both, z.object({ orderId: id, message: noteSchema }), async (c, i) => {
    await need(c.store.getOrder(i.orderId), "Pedido no encontrado");
    await c.store.addNote({ id: c.uid(), order_id: i.orderId, author_role: c.role, message: i.message, is_read: false, created_at: c.now().toISOString() });
    return {};
  }),
  "notes.markRead": act(both, z.object({ orderId: id }), async (c, i) => {
    await c.store.markNotesRead(i.orderId, c.role);
    return {};
  }),

  "shopping.add": act(both, shoppingSchema.extend({ related_order_id: id.nullable() }), async (c, i) => {
    if (i.related_order_id) await need(c.store.getOrder(i.related_order_id), "El pedido relacionado no existe");
    await c.store.putShopping({ ...i, id: c.uid(), status: "pending", cost: null, created_at: c.now().toISOString(), bought_at: null });
    return {};
  }),
  "shopping.markBought": act(att, z.object({ id, cost: z.number().int().min(0).max(MAX_MONEY).nullable() }), async (c, i) => {
    const item = await need(c.store.getShopping(i.id), "Ítem no encontrado");
    if (item.status === "bought") throw new AppError(409, "Ese ítem ya fue marcado como comprado");
    const at = c.now();
    await c.store.putShopping({ ...item, status: "bought", cost: i.cost, bought_at: at.toISOString() });
    if (i.cost && i.cost > 0) {
      await c.store.addExpense({ id: c.uid(), description: item.item_name, amount: i.cost, shopping_item_id: item.id, expense_date: localDate(at), created_at: at.toISOString() });
    }
    return {};
  }),
  "shopping.remove": act(both, z.object({ id }), async (c, i) => {
    await c.store.deleteShopping(i.id);
    return {};
  }),

  "catalog.add": act(att, catalogBody, async (c, i) => {
    await c.store.putCatalog({ ...i, id: c.uid(), is_active: true, created_at: c.now().toISOString() });
    return {};
  }),
  "catalog.update": act(att, z.object({ id, ...catalogBody.shape }), async (c, { id: pid, ...rest }) => {
    const p = await need(c.store.getCatalog(pid), "Producto no encontrado");
    await c.store.putCatalog({ ...p, ...rest });
    return {};
  }),
  "catalog.setActive": act(att, z.object({ id, active: z.boolean() }), async (c, i) => {
    const p = await need(c.store.getCatalog(i.id), "Producto no encontrado");
    await c.store.putCatalog({ ...p, is_active: i.active });
    return {};
  }),

  "expenses.add": act(att, expenseSchema, async (c, i) => {
    const at = c.now();
    await c.store.addExpense({ ...i, id: c.uid(), shopping_item_id: null, expense_date: localDate(at), created_at: at.toISOString() });
    return {};
  }),
  "expenses.remove": act(att, z.object({ id }), async (c, i) => {
    await c.store.deleteExpense(i.id);
    return {};
  }),
};

/** Valida permiso (primero) y entrada (después) y ejecuta. Lanza AppError o ZodError. */
export async function dispatch(c: Ctx, name: unknown, rawInput: unknown): Promise<unknown> {
  if (typeof name !== "string" || !Object.hasOwn(actions, name)) throw new AppError(400, "Acción desconocida");
  const a = actions[name];
  if (!a.roles.includes(c.role)) throw new AppError(403, "No tienes permiso para esta acción");
  return a.run(c, a.schema.parse(rawInput));
}

/**
 * Minimización de datos: Cocina NUNCA recibe precios, señas, cobros, cuentas, catálogo con precios,
 * teléfonos ni direcciones. Se quita en el servidor, no solo se oculta en la pantalla.
 */
export function redactFor(role: Role, s: DataState): DataState {
  if (role === "attendance") return s;
  const orders = s.orders
    .filter((o) => o.status !== "delivered")
    .map((o) => ({ ...o, customer_phone: "", delivery_address: null, delivery_fee: 0, total_price: 0, deposit_paid: 0, balance_paid_at_delivery: false }));
  const ids = new Set(orders.map((o) => o.id));
  return {
    ready: true,
    orders,
    notes: s.notes.filter((n) => ids.has(n.order_id)),
    shopping: s.shopping.map((i) => ({ ...i, cost: null })),
    catalog: [],
    expenses: [],
  };
}
