import type {
  CatalogProduct,
  DataState,
  Order,
  OrderInput,
  OrderStatus,
  Role,
  Urgency,
} from "../types";

// Contratos que implementan DemoRepository (Fase 1) y SupabaseRepository (Fase 2).
// La interfaz gráfica solo conoce estos contratos, nunca SQL ni localStorage.

export interface OrdersService {
  create(input: OrderInput): Promise<Order>;
  update(id: string, input: OrderInput): Promise<void>;
  setStatus(id: string, status: OrderStatus): Promise<void>;
  acknowledgeModified(id: string): Promise<void>;
  setFinishedImage(id: string, url: string): Promise<void>;
  markDelivered(id: string): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface NotesService {
  add(orderId: string, role: Role, message: string): Promise<void>;
  markReadFor(orderId: string, reader: Role): Promise<void>;
}

export interface ShoppingService {
  add(input: { item_name: string; quantity: string; urgency: Urgency; related_order_id: string | null }): Promise<void>;
  markBought(id: string, cost: number | null): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface CatalogService {
  add(input: { name: string; default_price: number; default_details: string | null }): Promise<void>;
  update(id: string, input: { name: string; default_price: number; default_details: string | null }): Promise<void>;
  setActive(id: string, active: boolean): Promise<void>;
}

export interface CustomersService {
  /** Anonimiza todos los pedidos de una persona (nombre, teléfono, dirección, textos y fotos). Conserva fechas y montos. */
  erase(phone: string): Promise<void>;
}

export interface ExpensesService {
  add(input: { description: string; amount: number }): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface DataSource {
  subscribe(listener: () => void): () => void;
  getSnapshot(): DataState;
  getServerSnapshot(): DataState;
  orders: OrdersService;
  notes: NotesService;
  shopping: ShoppingService;
  catalog: CatalogService;
  expenses: ExpensesService;
  customers: CustomersService;
  reset?(): void;
}

export type { CatalogProduct };
