// Datos del responsable y reglas de privacidad. Se muestran en /privacidad y se usan para atender derechos de los clientes.
// Los valores entre [corchetes] están por completar: mientras existan, la página muestra el aviso como BORRADOR.
import type { Order, OrderNote } from "./types.ts";

export const PRIVACY = {
  updatedAt: "[fecha de publicación]",
  controller: "[Nombre completo o razón social]",
  rut: "[RUT]",
  address: "[Dirección]",
  email: "[correo de contacto]",
  phone: "[+56 9 XXXX XXXX]",
  databaseRegion: "[región de Supabase]",
  hostingRegion: "[región de Vercel]",
  // Plazos propuestos (ver docs/AVISO_PRIVACIDAD.md). El primero se usa para avisar qué clientes ya cumplieron el plazo.
  retentionMonths: { orders: 24, address: 3, photos: 12, backups: 1 },
  responseDays: 30,
} as const;

/** ¿Falta completar algún dato del responsable? Si es así, el aviso se muestra como borrador. */
export const privacyIsDraft = () =>
  [PRIVACY.updatedAt, PRIVACY.controller, PRIVACY.rut, PRIVACY.address, PRIVACY.email, PRIVACY.phone, PRIVACY.databaseRegion, PRIVACY.hostingRegion].some((v) =>
    v.startsWith("["),
  );

export const ERASED_NAME = "Cliente eliminado";
export const ERASED_TITLE = "Pedido anonimizado";

const digits = (p: string) => p.replace(/\D/g, "");
export const samePhone = (a: string, b: string) => digits(a) !== "" && digits(a) === digits(b);

/** Teléfono sustituto, único y con formato válido (solo dígitos), para el cliente anonimizado. */
export function erasedPhone(uid: () => string): string {
  let d = "";
  while (d.length < 9) d += digits(uid());
  return "000" + d.slice(0, 9);
}

/**
 * Quita de un pedido TODO lo que identifica a la persona o puede contenerlo (nombre, teléfono, dirección, textos libres
 * y fotos). Se conservan fechas, estado y montos, porque las cuentas del negocio los necesitan.
 */
export function anonymizeOrder(o: Order, phone: string): Order {
  return {
    ...o,
    customer_name: ERASED_NAME,
    customer_phone: phone,
    delivery_address: null,
    product_title: ERASED_TITLE,
    flavor_details: null,
    dedication_text: null,
    allergies_notes: null,
    description: null,
    observations: null,
    reference_image_url: null,
    finished_image_url: null,
    modified_since_chef_seen: false,
  };
}

/** Un cliente solo se puede anonimizar cuando no tiene pedidos en curso. */
export const hasOpenOrders = (orders: Order[]) => orders.some((o) => o.status !== "delivered");

export interface CustomerSummary {
  phone: string;
  name: string;
  orders: number;
  open: number;
  lastDelivery: string; // ISO de la última entrega (o pedido)
}

/** Agrupa los pedidos por teléfono. Los clientes ya anonimizados no se listan. */
export function listCustomers(orders: Order[]): CustomerSummary[] {
  const by = new Map<string, CustomerSummary>();
  for (const o of orders) {
    if (o.customer_name === ERASED_NAME) continue;
    const k = digits(o.customer_phone);
    const cur = by.get(k);
    if (!cur) by.set(k, { phone: o.customer_phone, name: o.customer_name, orders: 1, open: o.status === "delivered" ? 0 : 1, lastDelivery: o.delivery_at });
    else {
      cur.orders++;
      if (o.status !== "delivered") cur.open++;
      if (o.delivery_at > cur.lastDelivery) cur.lastDelivery = o.delivery_at;
    }
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** ¿Pasó el plazo de conservación desde su última entrega, sin pedidos en curso? */
export function overRetention(c: CustomerSummary, now: Date, months: number = PRIVACY.retentionMonths.orders): boolean {
  if (c.open > 0) return false;
  const limit = new Date(now);
  limit.setMonth(limit.getMonth() - months);
  return new Date(c.lastDelivery) < limit;
}

/** Copia de los datos de una persona (derechos de acceso y portabilidad). Las fotos no se incluyen: se informa si existen. */
export function buildCustomerExport(orders: Order[], notes: OrderNote[], phone: string, now: Date) {
  const mine = orders.filter((o) => samePhone(o.customer_phone, phone));
  const ids = new Set(mine.map((o) => o.id));
  return {
    generado: now.toISOString(),
    responsable: PRIVACY.controller,
    cliente: { nombre: mine[0]?.customer_name ?? "", telefono: mine[0]?.customer_phone ?? phone },
    pedidos: mine.map((o) => ({
      codigo: o.id.slice(0, 6).toUpperCase(),
      creado: o.created_at,
      entrega: o.delivery_at,
      modalidad: o.delivery_type === "delivery" ? "delivery" : "retiro",
      direccion: o.delivery_address,
      producto: o.product_title,
      porciones: o.portions,
      sabores_y_detalles: o.flavor_details,
      dedicatoria: o.dedication_text,
      alergias: o.allergies_notes,
      descripcion: o.description,
      observaciones: o.observations,
      estado: o.status,
      precio: o.total_price,
      envio: o.delivery_fee,
      sena: o.deposit_paid,
      saldo_pagado_al_entregar: o.balance_paid_at_delivery,
      foto_de_referencia: !!o.reference_image_url,
      foto_terminado: !!o.finished_image_url,
    })),
    notas_internas: notes.filter((n) => ids.has(n.order_id)).map((n) => ({ pedido: n.order_id.slice(0, 6).toUpperCase(), de: n.author_role === "chef" ? "Cocina" : "Atención", mensaje: n.message, fecha: n.created_at })),
  };
}
