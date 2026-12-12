// Mensajes de WhatsApp para el cliente. Los arma el navegador y los envía una persona con wa.me (nunca automático).
// Formato de WhatsApp: *negrita*. Solo se incluyen las líneas que tienen dato.
import { balanceOf } from "./domain.ts";
import { money } from "./format.ts";
import type { Order } from "./types.ts";

const FIRM = "Delicias PiliPili";
// Si se define NEXT_PUBLIC_SITE_URL (la dirección pública de la app), la confirmación incluye el enlace al aviso de privacidad.
const SITE = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "");

/** "sábado 14 de diciembre, 15:30 hrs" */
export function longDateTime(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
  const time = d.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day}, ${time} hrs`;
}

const line = (label: string, value: string | null | undefined) => (value?.trim() ? `• ${label}: ${value.trim()}` : null);
const join = (parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join("\n");

function moneyLines(o: Order): string {
  const isDelivery = o.delivery_type === "delivery";
  const total = o.total_price + o.delivery_fee;
  const balance = balanceOf(o);
  return join([
    `💰 *Resumen de pago*`,
    `• Torta/producto: ${money(o.total_price)}`,
    isDelivery && o.delivery_fee > 0 && `• Envío: ${money(o.delivery_fee)}`,
    `• Total: ${money(total)}`,
    `• Seña recibida: ${money(o.deposit_paid)}`,
    balance > 0 ? `• *Saldo a pagar: ${money(balance)}*` : `• *Saldo a pagar: ${money(0)}* (pedido pagado completo ✅)`,
  ]);
}

export function confirmMsg(o: Order): string {
  const isDelivery = o.delivery_type === "delivery";
  return join([
    `¡Hola ${o.customer_name}! 👋 Te escribimos de ${FIRM}.`,
    `Confirmamos tu pedido con estos datos, por favor revisa que esté todo correcto:`,
    ``,
    `🎂 *Tu pedido*`,
    line("Producto", o.product_title),
    line("Porciones", o.portions),
    line("Sabores y detalles", o.flavor_details),
    line("Dedicatoria", o.dedication_text && `"${o.dedication_text.trim()}"`),
    line("Alergias o cuidados", o.allergies_notes),
    line("Descripción", o.description),
    line("Observaciones", o.observations),
    ``,
    `📅 *Entrega*`,
    `• Fecha y hora: ${longDateTime(o.delivery_at)}`,
    isDelivery ? `• Modalidad: delivery` : `• Modalidad: retiro en local`,
    isDelivery && line("Dirección", o.delivery_address),
    ``,
    moneyLines(o),
    ``,
    `Si algo no coincide o quieres cambiar algún detalle, avísanos por aquí y lo corregimos. ¡Muchas gracias por tu preferencia! 🧁`,
    SITE && `🔒 Cómo cuidamos tus datos: ${SITE}/privacidad`,
  ]);
}

export function readyMsg(o: Order): string {
  const isDelivery = o.delivery_type === "delivery";
  const balance = balanceOf(o);
  return join([
    `¡Hola ${o.customer_name}! 🎉 Tu pedido de ${FIRM} ya está listo:`,
    `🎂 ${o.product_title}${o.portions ? ` (${o.portions})` : ""}`,
    ``,
    `📅 ${isDelivery ? "Te lo llevamos" : "Puedes retirarlo"} el ${longDateTime(o.delivery_at)}.`,
    isDelivery && o.delivery_address?.trim() && `📍 Dirección: ${o.delivery_address.trim()}`,
    ``,
    balance > 0
      ? `💰 *Saldo a pagar al ${isDelivery ? "recibirlo" : "retirar"}: ${money(balance)}*`
      : `💰 Tu pedido está pagado completo ✅`,
    ``,
    `¡Gracias por elegirnos! Cualquier duda, escríbenos por aquí. 🧁`,
  ]);
}
