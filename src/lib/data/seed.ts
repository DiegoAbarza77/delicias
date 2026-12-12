import { makeUid } from "../uid";
import type { DataState } from "../types";

const uid = () => makeUid();

function at(dayOffset: number, hour: number, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// Imagen de referencia ficticia (SVG) para poder probar el zoom sin fotos reales.
const sampleRef =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600'><rect width='600' height='600' fill='#fde7ef'/><circle cx='300' cy='360' r='170' fill='#f9a8c4'/><rect x='150' y='300' width='300' height='150' rx='20' fill='#f472a3'/><circle cx='300' cy='240' r='40' fill='#fff'/><text x='300' y='555' font-size='34' text-anchor='middle' fill='#9d174d' font-family='sans-serif'>Referencia de ejemplo</text></svg>`,
  );

export function createSeed(): DataState {
  const now = new Date().toISOString();
  const o1 = uid(), o2 = uid(), o3 = uid(), o4 = uid();
  return {
    ready: true,
    orders: [
      {
        id: o1, customer_name: "María González", customer_phone: "+56912345678",
        delivery_at: at(0, 17), delivery_type: "pickup", delivery_address: null, delivery_fee: 0,
        product_title: "Torta de cumpleaños 2 pisos", portions: "20 porciones",
        flavor_details: "Vainilla con manjar y frutillas", dedication_text: "Feliz cumple Sofi 🎂",
        allergies_notes: "Sin nueces", description: "Torta de dos pisos con cobertura de crema y frutillas frescas, borde de merengue.", observations: "El cliente retira personalmente; avisar 30 minutos antes.", reference_image_url: sampleRef, finished_image_url: null,
        status: "decorating", total_price: 38000, deposit_paid: 15000, balance_paid_at_delivery: false,
        modified_since_chef_seen: true, created_at: now, updated_at: now,
      },
      {
        id: o2, customer_name: "Carlos Benítez", customer_phone: "+56987654321",
        delivery_at: at(0, 12, 30), delivery_type: "delivery", delivery_address: "Av. Providencia 1234, Santiago", delivery_fee: 3000,
        product_title: "Box de 24 cupcakes", portions: "24 unidades",
        flavor_details: "12 chocolate, 12 red velvet", dedication_text: null,
        allergies_notes: null, description: "Mitad chocolate, mitad red velvet, con topping de crema y chispas.", observations: null, reference_image_url: null, finished_image_url: null,
        status: "preparing", total_price: 24000, deposit_paid: 12000, balance_paid_at_delivery: false,
        modified_since_chef_seen: false, created_at: now, updated_at: now,
      },
      {
        id: o3, customer_name: "Lucía Martínez", customer_phone: "+56955512345",
        delivery_at: at(1, 10), delivery_type: "pickup", delivery_address: null, delivery_fee: 0,
        product_title: "Cheesecake de frutos rojos", portions: "12 porciones",
        flavor_details: "Base de galleta, coulis de frutos rojos", dedication_text: null,
        allergies_notes: "Celíaca: sin gluten en la base", description: null, observations: "Sin gluten estricto: usar utensilios y moldes limpios.", reference_image_url: null, finished_image_url: null,
        status: "new", total_price: 22000, deposit_paid: 11000, balance_paid_at_delivery: false,
        modified_since_chef_seen: false, created_at: now, updated_at: now,
      },
      {
        id: o4, customer_name: "Andrea Rojas", customer_phone: "+56944478901",
        delivery_at: at(4, 16), delivery_type: "pickup", delivery_address: null, delivery_fee: 0,
        product_title: "Torta de bodas (3 pisos)", portions: "60 porciones",
        flavor_details: "Chocolate y mousse de maracuyá", dedication_text: "Ana & Luis",
        allergies_notes: null, description: "Torta de 3 pisos para boda, decoración con flores comestibles blancas.", observations: "Entregar en caja reforzada.", reference_image_url: null, finished_image_url: null,
        status: "new", total_price: 120000, deposit_paid: 60000, balance_paid_at_delivery: false,
        modified_since_chef_seen: false, created_at: now, updated_at: now,
      },
    ],
    notes: [
      { id: uid(), order_id: o1, author_role: "chef", message: "¿El moño va rosa o blanco?", is_read: false, created_at: now },
    ],
    shopping: [
      { id: uid(), item_name: "Crema para batir", quantity: "6 litros", urgency: "urgent", status: "pending", related_order_id: o1, cost: null, created_at: now, bought_at: null },
      { id: uid(), item_name: "Cajas para torta 30cm", quantity: "10 unidades", urgency: "week", status: "pending", related_order_id: null, cost: null, created_at: now, bought_at: null },
    ],
    catalog: [
      { id: uid(), name: "Torta de cumpleaños (1 piso)", default_price: 28000, default_details: "Vainilla o chocolate", is_active: true, created_at: now },
      { id: uid(), name: "Box de 12 cupcakes", default_price: 14000, default_details: null, is_active: true, created_at: now },
      { id: uid(), name: "Cheesecake", default_price: 22000, default_details: "12 porciones", is_active: true, created_at: now },
      { id: uid(), name: "Alfajores (docena)", default_price: 9000, default_details: null, is_active: true, created_at: now },
    ],
    expenses: [
      { id: uid(), description: "Harina y azúcar", amount: 12000, shopping_item_id: null, expense_date: now.slice(0, 10), created_at: now },
    ],
  };
}
