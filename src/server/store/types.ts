import type { CatalogProduct, DataState, Expense, Order, OrderNote, Role, ShoppingItem } from "../../lib/types.ts";

export interface SessionRecord {
  id_hash: string;
  role: Role;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface AttemptRecord {
  key: string;
  failures: number;
  first_failure_at: string;
  locked_until: string | null;
}

export type ImageKind = "reference" | "finished";

/**
 * Capa de almacenamiento del servidor. Primitivas simples: las reglas de negocio viven en service.ts,
 * así se prueban una sola vez contra MemoryStore y SupabaseStore solo traduce a tablas.
 * Convención: getOrder() devuelve las imágenes como REFERENCIAS internas; readAll() las devuelve ya
 * resueltas a algo que el navegador pueda mostrar (en Supabase, URL firmadas temporales).
 */
export interface Store {
  readAll(): Promise<DataState>;

  getOrder(id: string): Promise<Order | null>;
  putOrder(order: Order): Promise<void>;
  deleteOrder(id: string): Promise<void>;
  /** Borra los mensajes internos de un pedido (derecho de supresión). */
  deleteNotes(orderId: string): Promise<void>;
  /** Borra la ficha del cliente con ese teléfono (si ya no tiene pedidos que la usen). En memoria no hay ficha aparte. */
  deleteCustomer(phone: string): Promise<void>;

  addNote(note: OrderNote): Promise<void>;
  markNotesRead(orderId: string, reader: Role): Promise<void>;

  getShopping(id: string): Promise<ShoppingItem | null>;
  putShopping(item: ShoppingItem): Promise<void>;
  deleteShopping(id: string): Promise<void>;

  getCatalog(id: string): Promise<CatalogProduct | null>;
  putCatalog(product: CatalogProduct): Promise<void>;

  addExpense(expense: Expense): Promise<void>;
  deleteExpense(id: string): Promise<void>;

  saveImage(kind: ImageKind, orderId: string, bytes: Uint8Array): Promise<string>;
  deleteImage(kind: ImageKind, ref: string): Promise<void>;

  createSession(s: SessionRecord): Promise<void>;
  getSession(idHash: string): Promise<SessionRecord | null>;
  touchSession(idHash: string, lastSeenAt: string): Promise<void>;
  revokeSession(idHash: string, at: string): Promise<void>;

  getAttempt(key: string): Promise<AttemptRecord | null>;
  putAttempt(rec: AttemptRecord): Promise<void>;
  deleteAttempt(key: string): Promise<void>;

  /** Aviso (sin datos) de que algo cambió, para sincronizar otros dispositivos. Nunca debe fallar la operación. */
  notifyChanged(): Promise<void>;
}
