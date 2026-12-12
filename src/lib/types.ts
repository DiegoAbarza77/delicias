// Dinero siempre en enteros (unidad mínima de la moneda). Nunca float.
export type Role = "attendance" | "chef";
export type OrderStatus = "new" | "preparing" | "decorating" | "ready" | "delivered";
export type DeliveryType = "pickup" | "delivery";
export type Urgency = "urgent" | "week";

export interface Order {
  id: string;
  customer_name: string;
  customer_phone: string;
  delivery_at: string; // ISO
  delivery_type: DeliveryType;
  delivery_address: string | null;
  delivery_fee: number;
  product_title: string;
  portions: string | null;
  flavor_details: string | null;
  dedication_text: string | null;
  allergies_notes: string | null;
  description: string | null; // descripción general del pedido (la ven Atención y Cocina)
  observations: string | null; // observaciones adicionales (las ven Atención y Cocina)
  reference_image_url: string | null;
  finished_image_url: string | null;
  status: OrderStatus;
  total_price: number;
  deposit_paid: number;
  balance_paid_at_delivery: boolean;
  modified_since_chef_seen: boolean;
  created_at: string;
  updated_at: string;
}

export type OrderInput = Omit<
  Order,
  | "id"
  | "status"
  | "finished_image_url"
  | "balance_paid_at_delivery"
  | "modified_since_chef_seen"
  | "created_at"
  | "updated_at"
>;

export interface OrderNote {
  id: string;
  order_id: string;
  author_role: Role;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface ShoppingItem {
  id: string;
  item_name: string;
  quantity: string;
  urgency: Urgency;
  status: "pending" | "bought";
  related_order_id: string | null;
  cost: number | null;
  created_at: string;
  bought_at: string | null;
}

export interface CatalogProduct {
  id: string;
  name: string;
  default_price: number;
  default_details: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  shopping_item_id: string | null;
  expense_date: string; // YYYY-MM-DD
  created_at: string;
}

export interface DataState {
  ready: boolean;
  orders: Order[];
  notes: OrderNote[];
  shopping: ShoppingItem[];
  catalog: CatalogProduct[];
  expenses: Expense[];
}
