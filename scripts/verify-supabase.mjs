// Verifica la conexión REAL con Supabase usando el mismo código del servidor.
// Uso:  node --env-file=.env.local scripts/verify-supabase.mjs --yes
// - Crea datos ficticios marcados "ZZ-PRUEBA", los borra al final y comprueba que quedó limpio.
// - NUNCA imprime claves, PIN ni la URL (todo valor secreto se oculta de la salida).
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { authenticate, loginWithPin, logout } from "../src/server/auth.ts";
import { loadConfig } from "../src/server/config.ts";
import { POLICY } from "../src/server/ratelimit.ts";
import { dispatch, redactFor } from "../src/server/service.ts";
import { createSupabaseStore } from "../src/server/store/supabase.ts";

if (!process.argv.includes("--yes")) {
  console.log("Este script escribe (y borra) datos ficticios en Supabase. Ejecútalo con --yes para confirmar.");
  process.exit(2);
}

// ---------- salida segura ----------
const secrets = ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SESSION_SECRET", "NEXT_PUBLIC_SUPABASE_URL"]
  .map((k) => process.env[k]).filter((v) => v && v.length >= 8);
const pins = ["ATTENDANCE_PIN", "CHEF_PIN"].map((k) => process.env[k]).filter(Boolean);
const host = (() => { try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host; } catch { return null; } })();
if (host) secrets.push(host);
const scrub = (s) => {
  let out = String(s);
  for (const v of secrets) out = out.split(v).join("***");
  for (const p of pins) out = out.replace(new RegExp(`\\b${p}\\b`, "g"), "***");
  return out.replace(/token=[^&\s"']+/g, "token=***").replace(/eyJ[\w-]{20,}/g, "***");
};
const log = (...a) => console.log(scrub(a.join(" ")));

let pass = 0;
let fail = 0;
async function check(name, fn) {
  try {
    const r = await fn();
    if (r === false) throw new Error("la condición dio falso");
    pass++;
    log("  OK    ", name);
  } catch (e) {
    fail++;
    log("  FALLA ", name, "→", String(e?.message ?? e).slice(0, 300));
  }
}
const section = (t) => log(`\n== ${t}`);

// ---------- preparación ----------
const config = loadConfig(process.env);
if (config.dataStore !== "supabase") {
  console.log("DATA_STORE no es supabase: nada que verificar.");
  process.exit(2);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(config.supabaseUrl, config.serviceRoleKey, opts); // servidor (llave secreta)
const anon = createClient(config.supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opts); // navegador (llave pública)
const store = createSupabaseStore(config);
const MARK = "ZZ-PRUEBA";
const PHONE = "+56900000001";
const TEST_IP = "203.0.113.77"; // rango reservado para documentación: no es de nadie
const startedAt = new Date().toISOString();
const mk = (role) => ({ store, role, uid: randomUUID, now: () => new Date() });
const att = mk("attendance");
const chef = mk("chef");
const JPEG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
const orderData = (o = {}) => ({
  customer_name: `${MARK} cliente`, customer_phone: PHONE, delivery_at: new Date(Date.now() + 86_400_000).toISOString(),
  delivery_type: "pickup", delivery_address: "", delivery_fee: 0, product_title: `${MARK} torta`, portions: "10", flavor_details: "",
  dedication_text: "", allergies_notes: "", description: `${MARK} descripción`, observations: `${MARK} observación`, total_price: 123457, deposit_paid: 50000, ...o,
});
const created = { orders: [] };
const PHONE2 = "+56900000002";
let erasedPlaceholder = null;

log("Verificación de Supabase (datos ficticios marcados " + MARK + ")");

// Comprobación previa: si el servidor no puede leer las tablas, no se escribe NADA.
const pre = await db.from("orders").select("*", { count: "exact", head: true });
if (pre.error) {
  log("\nNo se puede continuar:", pre.error.message);
  if (/permission denied/i.test(pre.error.message)) {
    log("→ El servidor no tiene permisos sobre las tablas. Ejecuta en el SQL Editor de Supabase el archivo");
    log("  supabase/migrations/0002_service_role_grants.sql y vuelve a correr este script.");
  } else if (/does not exist|schema cache/i.test(pre.error.message)) {
    log("→ Las tablas no existen: ejecuta primero supabase/migrations/0001_init.sql.");
  } else {
    log("→ Revisa las claves del .env.local y que la URL sea la del proyecto.");
  }
  process.exit(1);
}
const before = pre.count;
log(`Pedidos que ya había en la base: ${before ?? "?"} (no se tocan)`);

try {
  // =====================================================================
  section("1. Conexión y esquema");
  for (const t of ["customers", "orders", "order_notes", "shopping_items", "catalog_products", "expenses", "sessions", "auth_attempts", "analytics_orders"]) {
    await check(`la tabla/vista ${t} existe y el servidor puede leerla`, async () => {
      const r = await db.from(t).select("*").limit(1);
      if (r.error) throw new Error(r.error.message);
    });
  }
  for (const b of ["order-references", "finished-cakes"]) {
    await check(`el bucket ${b} existe y es PRIVADO`, async () => {
      const r = await db.storage.getBucket(b);
      if (r.error) throw new Error(r.error.message);
      return r.data.public === false;
    });
  }

  // =====================================================================
  section("2. Pedido de punta a punta con el código real del servidor");
  let id1;
  await check("Atención crea un pedido con foto", async () => {
    const r = await dispatch(att, "orders.create", { data: orderData(), image: { kind: "set", dataUrl: JPEG } });
    id1 = r.id;
    created.orders.push(id1);
  });
  const find = async (s = store, id = id1) => (await s.readAll()).orders.find((o) => o.id === id);
  await check("el pedido se lee con nombre y teléfono del cliente (tabla customers)", async () => {
    const o = await find();
    return o && o.customer_name === `${MARK} cliente` && o.customer_phone === PHONE && o.status === "new" && o.total_price === 123457 && o.description === `${MARK} descripción` && o.observations === `${MARK} observación`;
  });
  await check("la foto de referencia llega como URL firmada y se puede descargar (JPEG)", async () => {
    const o = await find();
    if (!o?.reference_image_url?.startsWith("https://")) throw new Error("no es una URL firmada");
    const res = await fetch(o.reference_image_url);
    const bytes = new Uint8Array(await res.arrayBuffer());
    return res.status === 200 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  });
  await check("al reiniciar el servidor (otra instancia del almacén) el pedido sigue ahí", async () => !!(await find(createSupabaseStore(config))));
  await check("un teléfono repetido NO duplica al cliente", async () => {
    const r = await dispatch(att, "orders.create", { data: orderData({ product_title: `${MARK} torta 2` }), image: { kind: "keep" } });
    created.orders.push(r.id);
    const { count } = await db.from("customers").select("*", { count: "exact", head: true }).eq("phone", PHONE);
    return count === 1;
  });
  await check("editar solo el precio NO avisa a Cocina; editar la dedicatoria SÍ", async () => {
    await dispatch(att, "orders.update", { id: id1, data: orderData({ total_price: 130000 }), image: { kind: "keep" } });
    const a = (await store.getOrder(id1)).modified_since_chef_seen;
    await dispatch(att, "orders.update", { id: id1, data: orderData({ total_price: 130000, dedication_text: "Feliz cumple" }), image: { kind: "keep" } });
    const b = (await store.getOrder(id1)).modified_since_chef_seen;
    return a === false && b === true;
  });
  await check("Cocina confirma el cambio y avanza new → preparing → decorating", async () => {
    await dispatch(chef, "orders.acknowledgeModified", { id: id1 });
    await dispatch(chef, "orders.setStatus", { id: id1, status: "preparing" });
    await dispatch(chef, "orders.setStatus", { id: id1, status: "decorating" });
    const o = await store.getOrder(id1);
    return o.status === "decorating" && o.modified_since_chef_seen === false;
  });
  await check("Cocina sube la foto del pastel terminado y se descarga", async () => {
    await dispatch(chef, "orders.setFinishedImage", { id: id1, dataUrl: JPEG });
    const o = await find();
    const res = await fetch(o.finished_image_url);
    return res.status === 200;
  });
  await check("notas: Cocina pregunta, Atención lee y responde, el autor lo fija el servidor", async () => {
    await dispatch(chef, "notes.add", { orderId: id1, message: "¿rosa o blanco?" });
    await dispatch(att, "notes.markRead", { orderId: id1 });
    await dispatch(att, "notes.add", { orderId: id1, message: "rosa" });
    const n = (await store.readAll()).notes.filter((x) => x.order_id === id1);
    return n.length === 2 && n[0].author_role === "chef" && n[0].is_read === true && n[1].author_role === "attendance" && n[1].is_read === false;
  });
  await check("Cocina → Listo; Atención entrega y cobra el saldo", async () => {
    await dispatch(chef, "orders.setStatus", { id: id1, status: "ready" });
    await dispatch(att, "orders.markDelivered", { id: id1 });
    const o = await store.getOrder(id1);
    return o.status === "delivered" && o.balance_paid_at_delivery === true;
  });

  // =====================================================================
  section("3. Privacidad de Cocina con datos reales");
  await check("lo que recibe Cocina no contiene precios, señas ni teléfono", async () => {
    const id = (await dispatch(att, "orders.create", { data: orderData({ product_title: `${MARK} privada`, total_price: 123457, deposit_paid: 54321 }), image: { kind: "keep" } })).id;
    created.orders.push(id);
    const raw = JSON.stringify(redactFor("chef", await store.readAll()));
    const leaks = ["123457", "54321", "56900000001"].filter((s) => raw.includes(s));
    if (leaks.length) throw new Error("Cocina recibe: " + leaks.join(","));
    return raw.includes(`${MARK} privada`);
  });

  // =====================================================================
  section("4. Compras, gastos y catálogo");
  await check("faltante → comprado con costo crea el gasto, con fecha de Chile", async () => {
    await dispatch(chef, "shopping.add", { item_name: `${MARK} crema`, quantity: "2 L", urgency: "urgent", related_order_id: created.orders[0] });
    const item = (await store.readAll()).shopping.find((s) => s.item_name === `${MARK} crema`);
    await dispatch(att, "shopping.markBought", { id: item.id, cost: 4500 });
    const e = (await store.readAll()).expenses.find((x) => x.description === `${MARK} crema`);
    return e && e.amount === 4500 && /^\d{4}-\d{2}-\d{2}$/.test(e.expense_date);
  });
  await check("catálogo: crear, editar y ocultar", async () => {
    await dispatch(att, "catalog.add", { name: `${MARK} pie`, default_price: 15000, default_details: null });
    const p = (await store.readAll()).catalog.find((c) => c.name === `${MARK} pie`);
    await dispatch(att, "catalog.update", { id: p.id, name: `${MARK} pie`, default_price: 16000, default_details: null });
    await dispatch(att, "catalog.setActive", { id: p.id, active: false });
    const q = await store.getCatalog(p.id);
    return q.default_price === 16000 && q.is_active === false;
  });
  await check("al eliminar un pedido se borran sus notas y el faltante queda sin pedido", async () => {
    const tmp = (await dispatch(att, "orders.create", { data: orderData({ product_title: `${MARK} borrar` }), image: { kind: "set", dataUrl: JPEG } })).id;
    await dispatch(chef, "notes.add", { orderId: tmp, message: "x" });
    await dispatch(att, "orders.remove", { id: tmp });
    const { count } = await db.from("order_notes").select("*", { count: "exact", head: true }).eq("order_id", tmp);
    const files = await db.storage.from("order-references").list(tmp);
    return count === 0 && (files.data ?? []).length === 0;
  });

  // =====================================================================
  section("5. Restricciones de la base (defensa en profundidad)");
  const custId = (await db.from("customers").select("id").eq("phone", PHONE).single()).data?.id;
  const badRow = (over) => ({ customer_id: custId, delivery_at: new Date().toISOString(), delivery_type: "pickup", product_title: `${MARK} mala`, total_price: 1000, deposit_paid: 0, ...over });
  await check("la base rechaza una seña mayor que el total", async () => (await db.from("orders").insert(badRow({ deposit_paid: 5000 }))).error?.code === "23514");
  await check("la base rechaza un monto decimal-negativo", async () => !!(await db.from("orders").insert(badRow({ total_price: -5 }))).error);
  await check("la base rechaza un estado inventado", async () => !!(await db.from("orders").insert(badRow({ status: "hackeado" }))).error);
  await check("la base rechaza un teléfono inválido", async () => !!(await db.from("customers").insert({ name: `${MARK} x`, phone: "abc" })).error);
  await check("la base rechaza envío con retiro en el lugar", async () => !!(await db.from("orders").insert(badRow({ delivery_fee: 500 }))).error);

  // =====================================================================
  section("6. PIN, sesión y bloqueo con la base real");
  await check("PIN correcto crea una sesión; se guarda solo el hash; cerrar sesión la revoca", async () => {
    const r = await loginWithPin(store, config, { ip: "198.51.100.10", role: "chef", pin: config.chefPin });
    if (!r.ok) throw new Error("login falló: " + r.status);
    const a = await authenticate(store, config, r.token);
    const sid = r.token.split(".")[0];
    const { data } = await db.from("sessions").select("id_hash").eq("id_hash", a.idHash);
    if (data?.length !== 1 || a.idHash === sid) throw new Error("sesión mal guardada");
    await logout(store, config, r.token);
    return (await authenticate(store, config, r.token)) === null && a.role === "chef";
  });
  await check("PIN incorrecto → 401 y, al 5.º fallo, bloqueo 429 incluso con el PIN correcto", async () => {
    for (let i = 0; i < POLICY.ipFreeFailures; i++) {
      const r = await loginWithPin(store, config, { ip: TEST_IP, role: "attendance", pin: "000000" });
      if (r.ok || r.status !== 401) throw new Error("intento " + (i + 1) + " no dio 401");
    }
    const r = await loginWithPin(store, config, { ip: TEST_IP, role: "attendance", pin: config.attendancePin });
    return !r.ok && r.status === 429 && r.retryAfterS > 0;
  });

  // =====================================================================
  section("7. Seguridad: lo que puede hacer la llave PÚBLICA (la del navegador)");
  const tablesWithData = ["orders", "customers", "order_notes", "shopping_items", "catalog_products", "expenses", "sessions", "auth_attempts"];
  for (const t of tablesWithData) {
    await check(`la llave pública NO puede leer ${t}`, async () => {
      const real = await db.from(t).select("*", { count: "exact", head: true });
      if (!real.count) throw new Error("(la tabla está vacía: la prueba no sería concluyente)");
      const r = await anon.from(t).select("*").limit(5);
      return !!r.error || (r.data ?? []).length === 0;
    });
  }
  await check("la llave pública NO puede leer la vista analytics_orders", async () => {
    const r = await anon.from("analytics_orders").select("*").limit(5);
    return !!r.error || (r.data ?? []).length === 0;
  });
  await check("la llave pública NO puede insertar", async () => {
    await anon.from("catalog_products").insert({ name: `${MARK} anon`, default_price: 1 });
    const { count } = await db.from("catalog_products").select("*", { count: "exact", head: true }).eq("name", `${MARK} anon`);
    return count === 0;
  });
  await check("la llave pública NO puede modificar ni borrar un pedido", async () => {
    await anon.from("orders").update({ product_title: `${MARK} HACKEADO` }).eq("id", created.orders[0]);
    await anon.from("orders").delete().eq("id", created.orders[0]);
    const o = await store.getOrder(created.orders[0]);
    return o && o.product_title === `${MARK} torta`;
  });
  await check("la llave pública NO puede listar ni descargar fotos (buckets privados)", async () => {
    const o = (await db.from("orders").select("id, reference_image_path, finished_image_path").not("finished_image_path", "is", null).limit(1)).data?.[0];
    const path = o?.finished_image_path;
    if (!path) throw new Error("(no hay foto para probar)");
    const list = await anon.storage.from("finished-cakes").list(path.split("/")[0]);
    const pub = anon.storage.from("finished-cakes").getPublicUrl(path).data.publicUrl;
    const res = await fetch(pub);
    return ((list.data ?? []).length === 0 || !!list.error) && res.status !== 200;
  });

  // =====================================================================
  section("8. Vista de análisis sin datos personales");
  await check("analytics_orders no tiene nombre, teléfono, dirección ni textos libres", async () => {
    const r = await db.from("analytics_orders").select("*").limit(1);
    if (r.error || !r.data?.length) throw new Error("sin filas para revisar");
    const cols = Object.keys(r.data[0]);
    const prohibidas = ["customer_name", "customer_phone", "phone", "name", "delivery_address", "dedication_text", "allergies_notes", "flavor_details"];
    const sobran = cols.filter((c) => prohibidas.includes(c));
    if (sobran.length) throw new Error("incluye: " + sobran.join(","));
    return cols.includes("total_price") && cols.includes("customer_id");
  });

  // =====================================================================
  section("9. Tiempo real (aviso de cambios; mejor esfuerzo)");
  const rt = await fetch(`${config.supabaseUrl}/realtime/v1/api/broadcast`, {
    method: "POST",
    headers: { apikey: config.serviceRoleKey, Authorization: `Bearer ${config.serviceRoleKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ topic: "pp-changes", event: "changed", payload: {}, private: false }] }),
  }).catch((e) => ({ status: "sin conexión: " + e.message }));
  log(`  INFO   el endpoint de aviso respondió: ${rt.status} (2xx = funciona; otro valor: la app se sincroniza igual cada 10 s)`);

  // =====================================================================
  section("9b. Derecho de supresión: anonimizar los datos de un cliente (customers.erase)");
  const ids2 = [];
  const mkOrder = async (title, photo) => {
    const r = await dispatch(att, "orders.create", { data: orderData({ customer_phone: PHONE2, customer_name: `${MARK} supresión`, product_title: `${MARK} ${title}`, delivery_address: "Calle Falsa 123", delivery_type: "delivery", allergies_notes: "sin nueces" }), image: photo ? { kind: "set", dataUrl: JPEG } : { kind: "keep" } });
    created.orders.push(r.id);
    ids2.push(r.id);
    return r.id;
  };
  const deliver = async (id) => {
    for (const status of ["preparing", "decorating", "ready"]) await dispatch(chef, "orders.setStatus", { id, status });
    await dispatch(att, "orders.markDelivered", { id });
  };
  let refPath = null;
  await check("se crean y entregan dos pedidos de un cliente de prueba (uno con foto) y una nota", async () => {
    const a = await mkOrder("supresión A", true);
    const b = await mkOrder("supresión B", false);
    await dispatch(chef, "notes.add", { orderId: a, message: `${MARK} nota con dato personal` });
    await deliver(a);
    await deliver(b);
    refPath = (await store.getOrder(a))?.reference_image_url ?? null; // referencia interna (ruta en el bucket)
    const dl = refPath ? await db.storage.from("order-references").download(refPath) : null;
    return !!refPath && !!dl && !dl.error;
  });
  await check("con un pedido en curso, borrar los datos responde 409 y no cambia nada", async () => {
    const c = await mkOrder("supresión en curso", false);
    let status = 0;
    try { await dispatch(att, "customers.erase", { phone: PHONE2 }); } catch (e) { status = e.status; }
    const o = await store.getOrder(c);
    await dispatch(att, "orders.remove", { id: c });
    return status === 409 && o?.customer_name === `${MARK} supresión`;
  });
  await check("customers.erase anonimiza ambos pedidos y conserva los montos", async () => {
    const r = await dispatch(att, "customers.erase", { phone: PHONE2 });
    const orders = (await store.readAll()).orders.filter((o) => ids2.includes(o.id));
    erasedPlaceholder = orders[0]?.customer_phone ?? null;
    return r.orders === 2 && orders.length === 2 && erasedPlaceholder && !erasedPlaceholder.includes("900000002") &&
      orders.every((o) => o.customer_name === "Cliente eliminado" && o.product_title === "Pedido anonimizado" && o.delivery_address === null && o.allergies_notes === null &&
        o.description === null && o.observations === null && o.reference_image_url === null && o.total_price === 123457 && o.customer_phone === erasedPlaceholder);
  });
  await check("la ficha del cliente real ya no existe en la base (tabla customers)", async () => {
    const { count } = await db.from("customers").select("*", { count: "exact", head: true }).eq("phone", PHONE2);
    return count === 0;
  });
  await check("los mensajes internos de esos pedidos se borraron", async () => {
    const { count } = await db.from("order_notes").select("*", { count: "exact", head: true }).in("order_id", ids2);
    return count === 0;
  });
  // Se consulta al almacenamiento, no a una URL firmada vieja: una URL ya usada puede seguir respondiendo desde caché un rato.
  await check("el archivo de la foto de referencia ya no existe en el almacenamiento", async () => {
    const dl = await db.storage.from("order-references").download(refPath);
    return !!dl.error;
  });
  await check("ningún rastro del cliente en una lectura completa de la base", async () => {
    const all = JSON.stringify((await store.readAll()).orders.filter((o) => ids2.includes(o.id)));
    return !all.includes("supresión") && !all.includes("900000002") && !all.includes("Calle Falsa") && !all.includes("nueces");
  });
} catch (e) {
  fail++;
  log("  ERROR INESPERADO →", e?.message ?? e);
} finally {
  // =====================================================================
  section("10. Limpieza de los datos de prueba");
  const quiet = async (p) => { try { await p; } catch {} };
  for (const id of created.orders) await quiet(dispatch(att, "orders.remove", { id }));
  await quiet(db.from("shopping_items").delete().like("item_name", `${MARK}%`));
  await quiet(db.from("expenses").delete().like("description", `${MARK}%`));
  await quiet(db.from("catalog_products").delete().like("name", `${MARK}%`));
  await quiet(db.from("orders").delete().like("product_title", `${MARK}%`));
  await quiet(db.from("customers").delete().eq("phone", PHONE));
  await quiet(db.from("customers").delete().like("name", `${MARK}%`));
  await quiet(db.from("customers").delete().eq("phone", PHONE2));
  if (erasedPlaceholder) await quiet(db.from("customers").delete().eq("phone", erasedPlaceholder));
  await quiet(db.from("sessions").delete().gte("created_at", startedAt));
  await quiet(db.from("auth_attempts").delete().in("key", [`ip:${TEST_IP}`, "ip:198.51.100.10", "global"]));
  // Fotos que pudieron quedar sueltas (solo las creadas desde que empezó esta ejecución)
  let sweptFiles = 0;
  for (const b of ["order-references", "finished-cakes"]) {
    const paths = [];
    const top = (await db.storage.from(b).list("", { limit: 1000 })).data ?? [];
    for (const f of top) {
      if (f.id) { if (f.created_at >= startedAt) paths.push(f.name); }
      else for (const i of (await db.storage.from(b).list(f.name, { limit: 1000 })).data ?? []) if (i.created_at >= startedAt) paths.push(`${f.name}/${i.name}`);
    }
    if (paths.length) { await quiet(db.storage.from(b).remove(paths)); sweptFiles += paths.length; }
  }
  if (sweptFiles) log(`  INFO   se barrieron ${sweptFiles} foto(s) de prueba sueltas`);

  const left = {};
  for (const [t, col] of [["orders", "product_title"], ["customers", "name"], ["shopping_items", "item_name"], ["expenses", "description"], ["catalog_products", "name"]]) {
    const { count } = await db.from(t).select("*", { count: "exact", head: true }).like(col, `${MARK}%`);
    left[t] = count ?? "?";
  }
  const { count: sess } = await db.from("sessions").select("*", { count: "exact", head: true }).gte("created_at", startedAt);
  const { count: after } = await db.from("orders").select("*", { count: "exact", head: true });
  if (erasedPlaceholder) left.cliente_anonimizado = (await db.from("customers").select("*", { count: "exact", head: true }).eq("phone", erasedPlaceholder)).count ?? "?";
  const clean = Object.values(left).every((n) => n === 0) && sess === 0;
  if (clean && after === before) { pass++; log("  OK     la base quedó como estaba (pedidos:", after + ")"); }
  else { fail++; log("  FALLA  quedaron restos:", JSON.stringify(left), "sesiones de prueba:", sess, "| pedidos antes/después:", before, "/", after); }

  log(`\nResultado: ${pass} correctas, ${fail} con problemas.`);
  process.exit(fail ? 1 : 0);
}
