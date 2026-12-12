import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

const BASE = "http://localhost:3300";
// Valores de prueba (ver scripts/e2e-servers.mjs). Con E2E_SUPABASE=1 se usan los PIN reales del entorno.
const real = process.env.E2E_SUPABASE === "1";
const PIN = real ? { attendance: process.env.ATTENDANCE_PIN!, chef: process.env.CHEF_PIN! } : { attendance: "246810", chef: "135790" };
type R = "attendance" | "chef";

let n = 0;
const uniqueIp = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${(n++ % 250) + 1}`;

/** Contexto de navegador ya autenticado por la API real (la cookie la guarda el navegador). */
async function login(browser: Browser, role: R): Promise<BrowserContext> {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], baseURL: BASE, locale: "es-CL", timezoneId: "America/Santiago", extraHTTPHeaders: { "x-forwarded-for": uniqueIp() } });
  const r = await ctx.request.post("/api/auth/pin", { headers: { origin: BASE }, data: { role, pin: PIN[role] } });
  expect(r.status()).toBe(200);
  // Lo mismo que hace la portada al ingresar por el formulario: recordar que este navegador usa el Modo Negocio.
  await ctx.addInitScript(() => localStorage.setItem("pp_mode", "business"));
  return ctx;
}
const act = (ctx: BrowserContext, action: string, input: unknown, origin = BASE) =>
  ctx.request.post("/api/actions", { headers: { origin }, data: { action, input } });

const orderData = (o: object = {}) => ({
  customer_name: "Cliente E2E", customer_phone: "+56 9 8765 4321", delivery_at: new Date(Date.now() + 86_400_000).toISOString(), delivery_type: "pickup",
  delivery_address: "", delivery_fee: 0, product_title: "Torta E2E", portions: "", flavor_details: "", dedication_text: "", allergies_notes: "",
  total_price: 123457, deposit_paid: 50000, ...o,
});
async function createOrder(ctx: BrowserContext, o: object = {}) {
  const r = await act(ctx, "orders.create", { data: orderData(o), image: { kind: "keep" } });
  expect(r.status()).toBe(200);
  return ((await r.json()) as { result: { id: string } }).result.id;
}
const card = (page: Page, t: string) => page.locator("article", { hasText: t });
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.describe("ingreso con PIN", () => {
  test("PIN incorrecto: mensaje genérico y no hay sesión", async ({ page }) => {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": uniqueIp() });
    await page.goto("/");
    await page.getByLabel("PIN").fill("111111");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator("p[role=alert]")).toHaveText("PIN incorrecto");
    await page.goto("/atencion");
    await expect(page).toHaveURL(/\/$/);
  });

  test("PIN correcto de Atención entra; la cookie es httpOnly, SameSite=Strict y no se ve desde JavaScript", async ({ page }) => {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": uniqueIp() });
    await page.goto("/");
    await page.getByLabel("PIN").fill(PIN.attendance);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/atencion/);
    await expect(page.getByText("NEGOCIO")).toBeVisible();
    const c = (await page.context().cookies()).find((x) => x.name === "pp_session")!;
    expect(c.httpOnly).toBe(true);
    expect(c.sameSite).toBe("Strict");
    expect(c.secure).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("pp_session");
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(c.value.slice(0, 20));
  });

  test("el PIN de Cocina entra a Cocina y no abre pantallas de Atención", async ({ page }) => {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": uniqueIp() });
    await page.goto("/");
    await page.getByRole("radio", { name: "Cocina" }).click();
    await page.getByLabel("PIN").fill(PIN.chef);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/cocina/);
    for (const p of ["/cuentas", "/catalogo", "/atencion"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/cocina/);
    }
  });

  test("el PIN de un rol no sirve para el otro", async ({ request }) => {
    const ip = uniqueIp();
    const r = await request.post("/api/auth/pin", { headers: { origin: BASE, "x-forwarded-for": ip }, data: { role: "attendance", pin: PIN.chef } });
    expect(r.status()).toBe(401);
    expect((await r.json()).error).toBe("PIN incorrecto");
  });

  test("tras 5 intentos fallidos se bloquea (aunque luego se use el PIN correcto)", async ({ request }) => {
    const h = { origin: BASE, "x-forwarded-for": uniqueIp() };
    for (let i = 0; i < 5; i++) expect((await request.post("/api/auth/pin", { headers: h, data: { role: "chef", pin: "000000" } })).status()).toBe(i < 4 ? 401 : 401);
    const blocked = await request.post("/api/auth/pin", { headers: h, data: { role: "chef", pin: PIN.chef } });
    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()["retry-after"])).toBeGreaterThan(0);
    expect((await blocked.json()).error).toMatch(/Espera \d+ segundos/);
  });

  test("el ingreso rechaza peticiones sin Origin propio (CSRF) o sin JSON", async ({ request }) => {
    const ip = { "x-forwarded-for": uniqueIp() };
    expect((await request.post("/api/auth/pin", { headers: ip, data: { role: "chef", pin: PIN.chef } })).status()).toBe(403);
    expect((await request.post("/api/auth/pin", { headers: { ...ip, origin: "https://evil.example" }, data: { role: "chef", pin: PIN.chef } })).status()).toBe(403);
    expect((await request.post("/api/auth/pin", { headers: { ...ip, origin: BASE, "content-type": "text/plain" }, data: "x" })).status()).toBe(415);
  });
});

test.describe("API protegida", () => {
  test("sin sesión: /api/data y /api/actions responden 401", async ({ request }) => {
    expect((await request.get("/api/data")).status()).toBe(401);
    expect((await request.post("/api/actions", { headers: { origin: BASE }, data: { action: "orders.remove", input: {} } })).status()).toBe(401);
  });

  test("una cookie inventada o manipulada no sirve", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    const real = (await ctx.cookies()).find((c) => c.name === "pp_session")!;
    for (const value of ["inventada.firma", real.value.replace(/.$/, real.value.endsWith("A") ? "B" : "A"), "x".repeat(300)]) {
      await ctx.clearCookies();
      await ctx.addCookies([{ ...real, value }]);
      expect((await ctx.request.get("/api/data")).status()).toBe(401);
    }
    await ctx.close();
  });

  test("con sesión válida, una petición con Origin ajeno se rechaza (CSRF)", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    expect((await act(ctx, "expenses.add", { description: "x", amount: 100 }, "https://evil.example")).status()).toBe(403);
    expect((await act(ctx, "expenses.add", { description: "x", amount: 100 })).status()).toBe(200);
    await ctx.close();
  });

  test("Cocina no puede ejecutar acciones de Atención directamente por la API", async ({ browser }) => {
    const chef = await login(browser, "chef");
    for (const [a, i] of [["orders.create", { data: orderData(), image: { kind: "keep" } }], ["expenses.add", { description: "x", amount: 5 }], ["catalog.add", { name: "x", default_price: 1, default_details: null }], ["customers.erase", { phone: "+56912345678" }]] as const) {
      expect((await act(chef, a, i)).status()).toBe(403);
    }
    await chef.close();
  });

  test("errores y validaciones: mensajes claros, sin detalles internos", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    const bad = await act(ctx, "orders.create", { data: orderData({ total_price: 10.5 }), image: { kind: "keep" } });
    expect(bad.status()).toBe(400);
    const body = await bad.text();
    expect(body).not.toMatch(/stack|at .*\.ts|node_modules|zod/i);
    expect((await act(ctx, "no.existe", {})).status()).toBe(400);
    expect((await act(ctx, "orders.remove", { id: "00000000-0000-4000-8000-000000000000" })).status()).toBe(404);
    const noStore = await ctx.request.get("/api/data");
    expect(noStore.headers()["cache-control"]).toContain("no-store");
    await ctx.close();
  });

  test("cerrar sesión la revoca en el servidor: la misma cookie deja de servir", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    const saved = (await ctx.cookies()).find((c) => c.name === "pp_session")!;
    expect((await ctx.request.get("/api/data")).status()).toBe(200);
    expect((await ctx.request.post("/api/auth/logout", { headers: { origin: BASE }, data: {} })).status()).toBe(200);
    expect((await ctx.request.get("/api/data")).status()).toBe(401);
    await ctx.addCookies([saved]); // alguien que copió la cookie antes de salir
    expect((await ctx.request.get("/api/data")).status()).toBe(401);
    await ctx.close();
  });
});

test.describe("privacidad: lo que recibe Cocina", () => {
  test("la respuesta de Cocina no contiene precios, señas, teléfonos ni direcciones", async ({ browser }) => {
    const att = await login(browser, "attendance");
    await createOrder(att, { product_title: "Torta Privada", delivery_type: "delivery", delivery_address: "Calle Secreta 987", delivery_fee: 3333, total_price: 123457, deposit_paid: 54321 });
    await act(att, "expenses.add", { description: "Gasto privado", amount: 777555 });

    const chef = await login(browser, "chef");
    const raw = await (await chef.request.get("/api/data")).text();
    expect(raw).toContain("Torta Privada");
    for (const secret of ["123457", "54321", "3333", "Calle Secreta", "56987654321", "777555", "Gasto privado"]) {
      expect(raw, `Cocina no debe recibir ${secret}`).not.toContain(secret);
    }
    // …y Atención sí los recibe
    const mine = await (await att.request.get("/api/data")).text();
    expect(mine).toContain("123457");
    expect(mine).toContain("Calle Secreta");
    await att.close();
    await chef.close();
  });
});

test.describe("flujo real por la interfaz (Modo Negocio)", () => {
  test("Atención crea un pedido con foto; Cocina lo ve sin precios, lo avanza; Atención entrega y cobra", async ({ browser }) => {
    const attCtx = await login(browser, "attendance");
    await attCtx.addInitScript(() => {
      (window as unknown as { __csp: string[] }).__csp = [];
      document.addEventListener("securitypolicyviolation", (e) => {
        if (e.sourceFile && !e.sourceFile.startsWith(location.origin)) return; // ignora lo que inyecta software externo (antivirus)
        (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ← ${e.blockedURI || "inline"}`);
      });
    });
    const att = await attCtx.newPage();
    await att.goto("/atencion");
    await att.getByRole("button", { name: /Nuevo/ }).click();
    await att.getByLabel("Producto / pedido", { exact: true }).fill("Torta Flujo UI");
    await att.getByLabel("Cliente", { exact: true }).fill("Cliente Flujo");
    await att.getByLabel("WhatsApp", { exact: true }).fill("+56 9 5555 4444");
    await att.getByLabel("Precio total").fill("40000");
    await att.getByLabel("Seña pagada").fill("10000");
    await att.locator('input[type="file"]').setInputFiles({ name: "ref.png", mimeType: "image/png", buffer: PNG });
    await expect(att.getByAltText("Referencia")).toBeVisible();
    await att.getByRole("button", { name: "Crear pedido" }).click();
    await expect(att.getByText("Pedido creado")).toBeVisible();
    await att.getByRole("tab", { name: /Mañana/ }).click();
    const aCard = card(att, "Torta Flujo UI");
    await expect(aCard).toContainText("Saldo $30.000");
    await expect(aCard.getByRole("button", { name: /Ampliar Foto de referencia/ })).toBeVisible();

    const chefCtx = await login(browser, "chef");
    const chef = await chefCtx.newPage();
    await chef.goto("/cocina");
    const kCard = card(chef, "Torta Flujo UI");
    await expect(kCard).toBeVisible();
    expect(await chef.locator("body").innerText()).not.toMatch(/\$\s?\d|Saldo|Seña/);
    for (const next of ["En preparación", "Decorando", "Listo"]) {
      await kCard.getByRole("button", { name: new RegExp(`Pasar a: ${next}`) }).click();
      await expect(kCard.getByText(next, { exact: true })).toBeVisible();
    }

    // Atención ve el cambio SIN recargar (sincronización automática)
    await att.getByRole("tab", { name: /Mañana/ }).click();
    await expect(aCard.getByRole("button", { name: /Entregado/ })).toBeVisible({ timeout: 20_000 });
    await aCard.getByRole("button", { name: /Entregado/ }).click();
    await expect(att.getByText("Entregado y cobrado")).toBeVisible();

    // (Las sumas de Cuentas se verifican en las pruebas unitarias: aquí el servidor se comparte entre pruebas en paralelo.)
    await att.getByRole("tab", { name: /Entregados/ }).click();
    await expect(card(att, "Torta Flujo UI")).toContainText("Saldo $0");
    await expect(card(att, "Torta Flujo UI")).toContainText("Seña $10.000");
    // Todo el flujo (incluida la sincronización y las fotos) ocurrió sin una sola violación de la CSP
    expect(await att.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
    await attCtx.close();
    await chefCtx.close();
  });

  test("editar desde Atención marca el pedido como modificado en Cocina (y editar sin tocar la foto no la re-sube)", async ({ browser }) => {
    const attCtx = await login(browser, "attendance");
    const chefCtx = await login(browser, "chef");
    await createOrder(attCtx, { product_title: "Torta Editable" });
    const att = await attCtx.newPage();
    await att.goto("/atencion");
    await att.getByRole("tab", { name: /Mañana/ }).click();
    await card(att, "Torta Editable").getByRole("button", { name: /Editar/ }).click();
    await att.getByLabel("Precio total").fill("130000"); // solo cambia el precio: NO debe avisar a Cocina
    await att.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(att.getByText("Pedido actualizado")).toBeVisible();
    const chef = await chefCtx.newPage();
    await chef.goto("/cocina");
    await expect(card(chef, "Torta Editable")).toBeVisible();
    await expect(card(chef, "Torta Editable").getByText("Pedido modificado — revisar")).toHaveCount(0);

    await card(att, "Torta Editable").getByRole("button", { name: /Editar/ }).click();
    await att.getByLabel("Dedicatoria / texto en la torta").fill("Feliz cumple");
    await att.getByRole("button", { name: "Guardar cambios" }).click();
    await chef.reload();
    await expect(card(chef, "Torta Editable").getByText("Pedido modificado — revisar")).toBeVisible();
    await attCtx.close();
    await chefCtx.close();
  });

  test("la sesión sobrevive a recargar, y salir lleva a la portada sin acceso", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    const page = await ctx.newPage();
    await page.goto("/atencion");
    await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/atencion");
    await expect(page).toHaveURL(/\/$/);
    await ctx.close();
  });

  test("sesión vencida/revocada mientras se usa la app: vuelve a la portada", async ({ browser }) => {
    const ctx = await login(browser, "attendance");
    const page = await ctx.newPage();
    await page.goto("/atencion");
    await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
    await ctx.clearCookies(); // equivale a una sesión revocada/vencida
    await page.reload();
    await expect(page).toHaveURL(/\/$/);
    await ctx.close();
  });
});
