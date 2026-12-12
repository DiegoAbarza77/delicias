import { z } from "zod";

// Sin compilación JIT: zod probaría `new Function` (eval) y una CSP estricta lo reportaría como violación.
// Para pedidos de este tamaño la diferencia de velocidad es imperceptible.
z.config({ jitless: true });

// Esquemas reutilizables: en la Fase 2 el servidor validará con los mismos.
const MAX_MONEY = 100_000_000;
const money = z.number().int("Usa números enteros").min(0, "No puede ser negativo").max(MAX_MONEY, "Monto demasiado grande");
const text = (max: number) =>
  z.string().trim().max(max, `Máximo ${max} caracteres`).transform((v) => (v === "" ? null : v)).nullable();

// Campos añadidos después: si el cliente no los envía (versión anterior, datos viejos) se toman como vacíos.
const optionalText = (max: number) => text(max).optional().transform((v) => v ?? null);

const orderBase = z.object({
  customer_name: z.string().trim().min(1, "Falta el nombre del cliente").max(80),
  customer_phone: z
    .string()
    .trim()
    .refine((v) => /^\+?[\d\s()-]{7,20}$/.test(v) && v.replace(/\D/g, "").length >= 7, "Teléfono inválido"),
  delivery_at: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Fecha inválida"),
  delivery_type: z.enum(["pickup", "delivery"]),
  delivery_address: text(200),
  delivery_fee: money,
  product_title: z.string().trim().min(1, "Falta el producto").max(120),
  portions: text(60),
  flavor_details: text(300),
  dedication_text: text(200),
  allergies_notes: text(300),
  description: optionalText(500),
  observations: optionalText(500),
  reference_image_url: z.string().nullable(),
  total_price: money,
  deposit_paid: money,
});

const depositRule = {
  check: (o: { deposit_paid: number; total_price: number; delivery_fee: number }) => o.deposit_paid <= o.total_price + o.delivery_fee,
  opts: { message: "La seña no puede superar el total", path: ["deposit_paid"] },
};

export const orderSchema = orderBase.refine(depositRule.check, depositRule.opts);

/** Datos del pedido SIN la imagen: el servidor recibe la foto por un canal aparte y la valida. */
export const orderDataSchema = orderBase.omit({ reference_image_url: true }).refine(depositRule.check, depositRule.opts);

export const noteSchema = z.string().trim().min(1, "Escribe un mensaje").max(500);

export const shoppingSchema = z.object({
  item_name: z.string().trim().min(1, "Falta el ítem").max(100),
  quantity: z.string().trim().min(1, "Falta la cantidad").max(40),
  urgency: z.enum(["urgent", "week"]),
  related_order_id: z.string().nullable(),
});

export const catalogSchema = z.object({
  name: z.string().trim().min(1, "Falta el nombre").max(100),
  default_price: money,
  default_details: text(300),
});

export const expenseSchema = z.object({
  description: z.string().trim().min(1, "Falta la descripción").max(120),
  amount: money.refine((n) => n > 0, "Debe ser mayor a 0"),
});

export function firstError(err: unknown): string {
  if (err instanceof z.ZodError) return err.issues[0]?.message ?? "Datos inválidos";
  if (err instanceof Error) return err.message;
  return "Ocurrió un error";
}
