import { expect, test, type Page } from "@playwright/test";

type R = "attendance" | "chef";
const home = (r: R) => (r === "chef" ? "/cocina" : "/atencion");

async function enter(page: Page, role: R) {
  await page.goto("/");
  await page.getByRole("button", { name: role === "chef" ? /Entrar como Cocina/ : /Entrar como Atención/ }).click();
  await expect(page).toHaveURL(new RegExp(home(role)));
}
/** Cambia de rol conservando los datos (misma pestaña, mismo localStorage). */
async function switchTo(page: Page, role: R, path = home(role)) {
  await page.evaluate((r) => localStorage.setItem("pp_demo_role", r), role);
  await page.goto(path);
}
const card = (page: Page, title: string) => page.locator("article", { hasText: title });

test.describe("acceso y rutas", () => {
  test("la portada muestra Modo Negocio y el Demo", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Modo Negocio" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Probar Modo Demo" })).toBeVisible();
  });

  test("sin configurar, el Modo Negocio falla cerrado (no deja entrar con ningún PIN)", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("PIN").fill("246810");
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("no está configurado");
    await page.goto("/atencion");
    await expect(page).toHaveURL(/\/$/);
  });

  test("sin rol no se entra: redirige a la portada", async ({ page }) => {
    for (const p of ["/atencion", "/cocina", "/compras", "/cuentas", "/catalogo"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/$/);
    }
  });

  test("Cocina no puede abrir Cuentas ni Catálogo ni Atención", async ({ page }) => {
    await enter(page, "chef");
    for (const p of ["/cuentas", "/catalogo", "/atencion"]) {
      await page.goto(p);
      await expect(page).toHaveURL(/\/cocina/);
    }
  });

  test("Atención no abre la vista de Cocina", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/cocina");
    await expect(page).toHaveURL(/\/atencion/);
  });

  test("salir borra el rol", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/atencion");
    await expect(page).toHaveURL(/\/$/);
  });
});

test.describe("Cocina", () => {
  test("no muestra precios, señas ni saldos", async ({ page }) => {
    await enter(page, "chef");
    await expect(card(page, "Torta de cumpleaños 2 pisos")).toBeVisible();
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/\$\s?\d/);
    expect(text).not.toMatch(/Seña|Saldo|Total|Cuentas/i);
  });

  test("agrupa por Hoy / Mañana / Próximos y resalta alergias", async ({ page }) => {
    await enter(page, "chef");
    await expect(page.getByRole("heading", { name: /^Hoy \(2\)/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Mañana \(1\)/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Próximos \(1\)/ })).toBeVisible();
    await expect(page.getByText("ALERGIAS / NOTAS: Celíaca")).toBeVisible();
  });

  test("avanza el estado en un toque, hasta Listo, y no puede pasar a Entregado", async ({ page }) => {
    await enter(page, "chef");
    const c = card(page, "Box de 24 cupcakes");
    await expect(c.getByText("En preparación", { exact: true })).toBeVisible();
    await c.getByRole("button", { name: /Pasar a: Decorando/ }).click();
    await c.getByRole("button", { name: /Pasar a: Listo/ }).click();
    await expect(c.getByText("Listo", { exact: true })).toBeVisible();
    await expect(c.getByRole("button", { name: /Pasar a/ })).toHaveCount(0);
  });

  test("el aviso 'Pedido modificado' se confirma con Entendido", async ({ page }) => {
    await enter(page, "chef");
    const c = card(page, "Torta de cumpleaños 2 pisos");
    await expect(c.getByText("Pedido modificado — revisar")).toBeVisible();
    await c.getByRole("button", { name: /Entendido/ }).click();
    await expect(c.getByText("Pedido modificado — revisar")).toHaveCount(0);
  });

  test("la foto de referencia se amplía y se cierra", async ({ page }) => {
    await enter(page, "chef");
    await card(page, "Torta de cumpleaños 2 pisos").getByRole("button", { name: /Ampliar Foto de referencia/ }).click();
    const big = page.locator("div.fixed img");
    await expect(big).toBeVisible();
    await big.click({ position: { x: 5, y: 5 }, force: true });
    await expect(big).toHaveCount(0);
  });

  test("sube la foto del pastel terminado y Atención puede descargarla", async ({ page }) => {
    await enter(page, "chef");
    const c = card(page, "Torta de cumpleaños 2 pisos"); // ya está en Decorando
    await c.locator('input[type="file"]').setInputFiles({ name: "final.png", mimeType: "image/png", buffer: PNG });
    await expect(c.getByRole("button", { name: /Ampliar Pastel terminado/ })).toBeVisible();
    await switchTo(page, "attendance");
    await expect(card(page, "Torta de cumpleaños 2 pisos").getByRole("link", { name: /Descargar foto/ })).toBeVisible();
  });

  test("rechaza archivos que no son imágenes", async ({ page }) => {
    await enter(page, "chef");
    const c = card(page, "Torta de cumpleaños 2 pisos");
    await c.locator('input[type="file"]').setInputFiles({ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
    await expect(page.getByText("Solo se aceptan fotos JPG, PNG o WebP")).toBeVisible();
  });
});

test.describe("Atención", () => {
  test("muestra los pedidos de hoy con saldo, y las pestañas con conteo", async ({ page }) => {
    await enter(page, "attendance");
    await expect(page.getByRole("tab", { name: /Hoy 2/ })).toBeVisible();
    const c = card(page, "Torta de cumpleaños 2 pisos");
    await expect(c).toContainText("Total $38.000");
    await expect(c).toContainText("Seña $15.000");
    await expect(c).toContainText("Saldo $23.000");
    // Delivery suma el envío: 24.000 + 3.000 - 12.000
    await expect(card(page, "Box de 24 cupcakes")).toContainText("Saldo $15.000");
  });

  test("crea un pedido con foto y producto libre, y aparece en Mañana", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Producto / pedido", { exact: true }).fill("Torta de prueba");
    await page.getByLabel("Cliente", { exact: true }).fill("Cliente Test");
    await page.getByLabel("WhatsApp", { exact: true }).fill("+56 9 1111 2222");
    await page.getByLabel("Precio total").fill("20000");
    await page.getByLabel("Seña pagada").fill("5000");
    await expect(page.getByText("Saldo a cobrar: $15.000")).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles({ name: "ref.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByAltText("Referencia")).toBeVisible();
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByText("Pedido creado")).toBeVisible();
    await page.getByRole("tab", { name: /Mañana/ }).click();
    const c = card(page, "Torta de prueba");
    await expect(c).toBeVisible();
    await expect(c).toContainText("Saldo $15.000");
  });

  test("el producto frecuente autocompleta nombre y precio", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Producto frecuente (autocompleta)").selectOption({ label: "Cheesecake" });
    await expect(page.getByLabel("Producto / pedido", { exact: true })).toHaveValue("Cheesecake");
    await expect(page.getByLabel("Precio total")).toHaveValue("22000");
  });

  test("valida: formulario vacío muestra error amigable y no crea nada", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByText("Falta el nombre del cliente")).toBeVisible();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("valida: la seña no puede superar el total", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Producto / pedido", { exact: true }).fill("X");
    await page.getByLabel("Cliente", { exact: true }).fill("Y");
    await page.getByLabel("WhatsApp", { exact: true }).fill("+56912345678");
    await page.getByLabel("Precio total").fill("1000");
    await page.getByLabel("Seña pagada").fill("2000");
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByText("La seña no puede superar el total")).toBeVisible();
  });

  test("el texto con HTML se muestra como texto y no ejecuta código (XSS)", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    const evil = "<img src=x onerror=window.__xss=1>";
    await page.getByLabel("Producto / pedido", { exact: true }).fill(evil);
    await page.getByLabel("Cliente", { exact: true }).fill("<script>window.__xss=1</script>");
    await page.getByLabel("WhatsApp", { exact: true }).fill("+56912345678");
    await page.getByLabel("Precio total").fill("1000");
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await page.getByRole("tab", { name: /Mañana/ }).click();
    await expect(page.getByText(evil)).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test("editar un pedido lo marca como modificado para Cocina", async ({ page }) => {
    await enter(page, "attendance");
    await card(page, "Box de 24 cupcakes").getByRole("button", { name: /Editar/ }).click();
    await page.getByLabel("Dedicatoria / texto en la torta").fill("Feliz día papá");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Pedido actualizado")).toBeVisible();
    await switchTo(page, "chef");
    await expect(card(page, "Box de 24 cupcakes").getByText("Pedido modificado — revisar")).toBeVisible();
    await expect(card(page, "Box de 24 cupcakes")).toContainText("Feliz día papá");
  });

  test("los enlaces de WhatsApp son seguros y llevan el saldo", async ({ page }) => {
    await enter(page, "attendance");
    const link = card(page, "Torta de cumpleaños 2 pisos").getByRole("link", { name: /Confirmar por WhatsApp/ });
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
    const href = (await link.getAttribute("href"))!;
    const u = new URL(href);
    expect(u.origin + u.pathname).toBe("https://wa.me/56912345678");
    expect(u.searchParams.get("text")).toContain("Saldo a pagar: $23.000");
  });

  test("flujo completo: Cocina deja Listo → Atención avisa, entrega y cobra → Cuentas cuadran", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/cuentas");
    await expect(page.getByText("Cobrado (señas + entregas)").locator("..")).toContainText("$98.000");
    await expect(page.getByText("Pendiente por cobrar").locator("..")).toContainText("$109.000");
    await expect(page.getByText("Balance neto").locator("..")).toContainText("$86.000");

    await switchTo(page, "chef");
    await card(page, "Torta de cumpleaños 2 pisos").getByRole("button", { name: /Pasar a: Listo/ }).click();

    await switchTo(page, "attendance");
    const c = card(page, "Torta de cumpleaños 2 pisos");
    await expect(c.getByRole("link", { name: /Avisar: está listo/ })).toBeVisible();
    await c.getByRole("button", { name: /Entregado/ }).click();
    await expect(page.getByText("Entregado y cobrado")).toBeVisible();
    await page.getByRole("tab", { name: /Entregados/ }).click();
    await expect(card(page, "Torta de cumpleaños 2 pisos")).toContainText("Saldo $0");

    await page.goto("/cuentas");
    await expect(page.getByText("Cobrado (señas + entregas)").locator("..")).toContainText("$121.000");
    await expect(page.getByText("Pendiente por cobrar").locator("..")).toContainText("$86.000");
  });

  test("eliminar pide confirmación y se puede cancelar", async ({ page }) => {
    await enter(page, "attendance");
    const c = card(page, "Box de 24 cupcakes");
    await c.getByRole("button", { name: "Eliminar pedido" }).click();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(c).toBeVisible();
    await c.getByRole("button", { name: "Eliminar pedido" }).click();
    await page.getByRole("button", { name: "Eliminar", exact: true }).click();
    await expect(c).toHaveCount(0);
  });
});

test.describe("dudas, compras y cuentas", () => {
  test("hilo de dudas: Atención ve la duda del chef, la lee y responde; Cocina la recibe", async ({ page }) => {
    await enter(page, "attendance");
    const c = card(page, "Torta de cumpleaños 2 pisos");
    await expect(c.getByText(/Cocina tiene 1 duda sin leer/)).toBeVisible();
    await c.getByRole("button", { name: /Dudas y notas/ }).click();
    await expect(c.getByText("¿El moño va rosa o blanco?")).toBeVisible();
    await c.getByLabel("Mensaje").fill("Rosa, por favor");
    await c.getByRole("button", { name: "Enviar" }).click();
    await expect(c.getByText("Rosa, por favor")).toBeVisible();
    await expect(c.getByText(/Cocina tiene 1 duda sin leer/)).toHaveCount(0);
    await switchTo(page, "chef");
    const k = card(page, "Torta de cumpleaños 2 pisos");
    await expect(k.getByText(/1 nueva/)).toBeVisible();
  });

  test("el chef reporta un faltante, Atención lo marca comprado y el gasto llega a Cuentas", async ({ page }) => {
    await enter(page, "chef");
    await page.getByRole("button", { name: /Falta comprar/ }).click();
    await page.getByLabel("Ítem").fill("Chocolate cobertura");
    await page.getByLabel("Cantidad").fill("2 kg");
    await page.getByRole("button", { name: "Reportar" }).click();
    await expect(page.getByText("Faltante reportado")).toBeVisible();

    await switchTo(page, "attendance", "/atencion");
    await expect(page.getByText(/faltantes? por comprar/)).toBeVisible();
    await page.goto("/compras");
    const li = page.locator("li", { hasText: "Chocolate cobertura" });
    await expect(li).toContainText("Urgente hoy");
    await li.getByRole("button", { name: "Comprado" }).click();
    await page.getByLabel("Monto gastado (opcional)").fill("5000");
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByText("Marcado como comprado")).toBeVisible();

    await page.goto("/cuentas");
    await expect(page.getByText("Gastos registrados").locator("..")).toContainText("$17.000");
    await expect(page.getByText("Balance neto").locator("..")).toContainText("$81.000");
  });

  test("Cocina ve la lista de compras pero no puede marcar comprado", async ({ page }) => {
    await enter(page, "chef");
    await page.goto("/compras");
    await expect(page.getByText("Crema para batir")).toBeVisible();
    await expect(page.getByRole("button", { name: "Comprado" })).toHaveCount(0);
  });

  test("anotar un gasto manual y rechazar montos inválidos", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/cuentas");
    await page.getByLabel("Descripción del gasto").fill("Gas");
    await page.getByLabel("Monto", { exact: true }).fill("0");
    await page.getByRole("button", { name: "Anotar" }).click();
    await expect(page.getByText("Debe ser mayor a 0")).toBeVisible();
    await page.getByLabel("Monto", { exact: true }).fill("3500");
    await page.getByRole("button", { name: "Anotar" }).click();
    await expect(page.getByText("Gasto registrado")).toBeVisible();
    await expect(page.getByText("Gastos registrados").locator("..")).toContainText("$15.500");
  });

  test("catálogo: crear, ocultar un producto y que deje de ofrecerse en el pedido", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/catalogo");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Nombre").fill("Pie de limón");
    await page.getByLabel("Precio base").fill("15000");
    await page.getByRole("button", { name: "Guardar" }).click();
    await expect(page.getByText("Pie de limón")).toBeVisible();
    await page.locator("li", { hasText: "Cheesecake" }).getByRole("button", { name: "Ocultar" }).click();
    await page.goto("/atencion");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    const sel = page.getByLabel("Producto frecuente (autocompleta)");
    await expect(sel.locator("option", { hasText: "Pie de limón" })).toHaveCount(1);
    await expect(sel.locator("option", { hasText: "Cheesecake" })).toHaveCount(0);
  });
});

test.describe("persistencia y diseño móvil", () => {
  test("los datos sobreviven a recargar la página", async ({ page }) => {
    await enter(page, "chef");
    await card(page, "Box de 24 cupcakes").getByRole("button", { name: /Pasar a: Decorando/ }).click();
    await page.reload();
    await expect(card(page, "Box de 24 cupcakes").getByText("Decorando", { exact: true })).toBeVisible();
  });

  test("ninguna pantalla desborda horizontalmente en celular", async ({ page }) => {
    await enter(page, "attendance");
    for (const p of ["/atencion", "/compras", "/cuentas", "/catalogo"]) {
      await page.goto(p);
      await expect(page.getByRole("navigation")).toBeVisible();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, `desborde en ${p}`).toBeLessThanOrEqual(0);
    }
    await switchTo(page, "chef");
    await expect(page.getByRole("heading", { name: "Producción" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("las cabeceras de seguridad están presentes", async ({ request }) => {
    const r = await request.get("/");
    expect(r.headers()["x-content-type-options"]).toBe("nosniff");
    expect(r.headers()["x-frame-options"]).toBe("DENY");
    expect(r.headers()["x-powered-by"]).toBeUndefined();
  });

  test("el modal de pedido se cierra con Escape", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

// PNG 1x1 válido
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

// ---------- Política de seguridad de contenido (CSP) ----------
const watchCsp = (page: Page) =>
  page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => {
      // Se ignoran las que provoca software externo (p. ej. un antivirus que inyecta scripts en la página).
      if (e.sourceFile && !e.sourceFile.startsWith(location.origin)) return;
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ← ${e.blockedURI || "inline"}`);
    });
  });
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

test.describe("CSP y cabeceras de aislamiento", () => {
  test("la respuesta trae CSP con nonce, sin 'unsafe-inline' en scripts, y el nonce cambia en cada petición", async ({ request }) => {
    const a = (await request.get("/")).headers();
    const b = (await request.get("/")).headers();
    const csp = a["content-security-policy"];
    expect(csp).toBeTruthy();
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp.match(/script-src [^;]*/)![0]).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
    for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"]) expect(csp).toContain(d);
    expect(b["content-security-policy"]).not.toBe(csp); // otro nonce
    expect(a["cross-origin-opener-policy"]).toBe("same-origin");
    expect(a["cross-origin-resource-policy"]).toBe("same-origin");
    expect(a["x-frame-options"]).toBe("DENY");
  });

  test("la app completa funciona SIN violaciones de CSP (portada, pedidos, formulario, fotos, zoom, cocina)", async ({ page }) => {
    await watchCsp(page);
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: "r.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByAltText("Referencia")).toBeVisible();
    await page.keyboard.press("Escape");
    await switchTo(page, "chef");
    await card(page, "Torta de cumpleaños 2 pisos").getByRole("button", { name: /Ampliar Foto de referencia/ }).click();
    await expect(page.locator("div.fixed img")).toBeVisible();
    await page.goto("/compras");
    await page.goto("/");
    expect(await violations(page)).toEqual([]);
  });

  // Vectores reales de XSS (HTML inyectado en la página). Un script creado por el propio código ya confiable
  // (createElement) lo permite 'strict-dynamic' por diseño: la defensa contra eso es no tener fallos de inyección.
  for (const [nombre, inyectar] of [
    ["atributo onerror en HTML inyectado", () => { const d = document.createElement("div"); d.innerHTML = "<img src=x onerror=\"window.__pwned='onerror'\">"; document.body.appendChild(d); }],
    ["script insertado con document.write", () => { document.open(); document.write("<script>window.__pwned='write'</script>"); document.close(); }],
  ] as const) {
    test(`XSS bloqueado: ${nombre}`, async ({ page }) => {
      await watchCsp(page);
      await enter(page, "attendance");
      await page.evaluate(inyectar);
      await page.waitForTimeout(400);
      expect(await page.evaluate(() => (window as unknown as { __pwned?: string }).__pwned)).toBeUndefined();
    });
  }

  test("no se puede conectar a otro dominio (lo bloquea la CSP, no la falta de red)", async ({ page }) => {
    await page.addInitScript(() => {
      (window as unknown as { __raw: string[] }).__raw = [];
      document.addEventListener("securitypolicyviolation", (e) => (window as unknown as { __raw: string[] }).__raw.push(e.violatedDirective + " ← " + e.blockedURI));
    });
    await enter(page, "attendance");
    const outcome = await page.evaluate(() => fetch("https://example.org/", { mode: "no-cors" }).then(() => "permitido", () => "bloqueado"));
    expect(outcome).toBe("bloqueado");
    const raw = await page.evaluate(() => (window as unknown as { __raw: string[] }).__raw);
    expect(raw.some((v) => v.startsWith("connect-src") && v.includes("example.org"))).toBe(true);
  });
});

test.describe("descripción y observaciones del pedido", () => {
  test("se cargan en Atención, se ven en las dos vistas y editar la observación avisa a Cocina", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Producto / pedido", { exact: true }).fill("Torta Descrita");
    await page.getByLabel("Cliente", { exact: true }).fill("Cliente Desc");
    await page.getByLabel("WhatsApp", { exact: true }).fill("+56 9 4444 3333");
    await page.getByLabel("Precio total").fill("20000");
    await page.getByLabel("Descripción del pedido").fill("Torta rosada con mariposas\ny flores de azúcar");
    await page.getByLabel("Observaciones").fill("Retira la abuela por la tarde");
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByText("Pedido creado")).toBeVisible();
    await page.getByRole("tab", { name: /Mañana/ }).click();
    const a = card(page, "Torta Descrita");
    await expect(a).toContainText("Descripción: Torta rosada con mariposas");
    await expect(a).toContainText("flores de azúcar");
    await expect(a).toContainText("Observaciones: Retira la abuela por la tarde");

    await switchTo(page, "chef");
    const k = card(page, "Torta Descrita");
    await expect(k).toContainText("Torta rosada con mariposas");
    await expect(k).toContainText("Observaciones: Retira la abuela por la tarde");
    expect(await k.innerText()).not.toMatch(/$s?d/);
    await k.getByRole("button", { name: /Entendido|Pasar a/ }).first().isVisible();

    await switchTo(page, "attendance");
    await page.getByRole("tab", { name: /Mañana/ }).click();
    await card(page, "Torta Descrita").getByRole("button", { name: /Editar/ }).click();
    await page.getByLabel("Observaciones").fill("Retira el abuelo");
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await switchTo(page, "chef");
    await expect(card(page, "Torta Descrita").getByText("Pedido modificado — revisar")).toBeVisible();
    await expect(card(page, "Torta Descrita")).toContainText("Retira el abuelo");
  });

  test("los pedidos de ejemplo muestran descripción y observaciones", async ({ page }) => {
    await enter(page, "chef");
    await expect(card(page, "Torta de cumpleaños 2 pisos")).toContainText("borde de merengue");
    await expect(card(page, "Cheesecake de frutos rojos")).toContainText("Observaciones: Sin gluten estricto");
  });
});

test.describe("después de guardar, el pedido se ve en Atención", () => {
  const crear = async (page: Page, titulo: string, fecha?: string) => {
    await page.getByRole("button", { name: /Nuevo/ }).click();
    await page.getByLabel("Producto / pedido", { exact: true }).fill(titulo);
    await page.getByLabel("Cliente", { exact: true }).fill("Cliente Tab");
    await page.getByLabel("WhatsApp", { exact: true }).fill("+56 9 2222 1111");
    await page.getByLabel("Precio total").fill("10000");
    if (fecha) await page.getByLabel("Fecha y hora de entrega").fill(fecha);
    await page.getByRole("button", { name: "Crear pedido" }).click();
    await expect(page.getByText("Pedido creado").last()).toBeVisible();
  };
  const pad = (n: number) => String(n).padStart(2, "0");
  const enDias = (d: number) => { const t = new Date(); t.setDate(t.getDate() + d); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T15:00`; };

  test("con la fecha propuesta (mañana) el pedido aparece al instante, sin cambiar de pestaña a mano", async ({ page }) => {
    await enter(page, "attendance");
    await expect(page.getByRole("tab", { name: /Hoy/ })).toHaveAttribute("aria-selected", "true");
    await crear(page, "Torta Se Ve Ya");
    await expect(page.getByRole("tab", { name: /Mañana/ })).toHaveAttribute("aria-selected", "true");
    await expect(card(page, "Torta Se Ve Ya")).toBeVisible();
  });

  test("un pedido para hoy se queda en Hoy y uno para la semana va a Semana", async ({ page }) => {
    await enter(page, "attendance");
    await page.getByRole("tab", { name: /Semana/ }).click();
    await crear(page, "Torta Para Hoy", enDias(0));
    await expect(page.getByRole("tab", { name: /Hoy/ })).toHaveAttribute("aria-selected", "true");
    await expect(card(page, "Torta Para Hoy")).toBeVisible();
    await crear(page, "Torta Para Semana", enDias(5));
    await expect(page.getByRole("tab", { name: /Semana/ })).toHaveAttribute("aria-selected", "true");
    await expect(card(page, "Torta Para Semana")).toBeVisible();
  });

  test("al editar y cambiar la fecha, se muestra la pestaña nueva", async ({ page }) => {
    await enter(page, "attendance");
    await card(page, "Box de 24 cupcakes").getByRole("button", { name: /Editar/ }).click();
    await page.getByLabel("Fecha y hora de entrega").fill(enDias(4));
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByRole("tab", { name: /Semana/ })).toHaveAttribute("aria-selected", "true");
    await expect(card(page, "Box de 24 cupcakes")).toBeVisible();
  });
});

test.describe("privacidad", () => {
  test("el aviso de privacidad es público (sin PIN) y se marca como borrador mientras falten datos", async ({ page }) => {
    await page.goto("/privacidad");
    await expect(page.getByRole("heading", { name: "Aviso de privacidad", level: 1 })).toBeVisible();
    await expect(page.getByText("Qué datos guardamos")).toBeVisible();
    await expect(page.getByRole("note")).toContainText("Borrador");
    await expect(page).toHaveURL(/\/privacidad$/);
  });

  test("la portada enlaza al aviso", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Aviso de privacidad" }).click();
    await expect(page).toHaveURL(/\/privacidad$/);
  });

  test("Cocina no puede abrir Clientes", async ({ page }) => {
    await enter(page, "chef");
    await page.goto("/clientes");
    await expect(page).toHaveURL(/\/cocina/);
  });

  test("Clientes: con pedidos en curso no se pueden eliminar los datos", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/clientes");
    await page.getByRole("button", { name: "Eliminar datos de Carlos Benítez" }).click();
    await expect(page.getByRole("dialog")).toContainText("tiene 1 pedido en curso");
    await page.getByRole("button", { name: "Entendido" }).click();
    await expect(page.getByText("Carlos Benítez")).toBeVisible();
  });

  test("Clientes: exportar entrega un archivo con los datos de esa persona", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/clientes");
    const li = page.locator("li", { hasText: "María González" });
    const [dl] = await Promise.all([page.waitForEvent("download"), li.getByRole("button", { name: /Exportar datos/ }).click()]);
    expect(dl.suggestedFilename()).toMatch(/^datos-mar.a-gonz.lez\.json$/);
    const body = JSON.parse(await (await import("node:fs/promises")).readFile((await dl.path())!, "utf8"));
    expect(body.cliente.nombre).toBe("María González");
    expect(body.pedidos).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain("Carlos");
  });

  test("Clientes: eliminar datos de un cliente ya entregado lo anonimiza y las cuentas no cambian", async ({ page }) => {
    await enter(page, "attendance");
    await page.goto("/cuentas");
    const antes = await page.getByText("Cobrado (señas + entregas)").locator("..").innerText();

    await switchTo(page, "chef");
    await card(page, "Torta de cumpleaños 2 pisos").getByRole("button", { name: /Pasar a: Listo/ }).click();
    await switchTo(page, "attendance");
    await card(page, "Torta de cumpleaños 2 pisos").getByRole("button", { name: /Entregado/ }).click();
    await expect(page.getByText("Entregado y cobrado")).toBeVisible();
    await page.goto("/cuentas");
    const entregado = await page.getByText("Cobrado (señas + entregas)").locator("..").innerText();
    expect(entregado).not.toBe(antes); // el saldo ya se cobró

    await page.goto("/clientes");
    await page.getByRole("button", { name: "Eliminar datos de María González" }).click();
    await expect(page.getByRole("dialog")).toContainText("No se puede deshacer");
    await page.getByRole("button", { name: "Eliminar datos", exact: true }).click();
    await expect(page.getByText("Datos eliminados")).toBeVisible();
    await expect(page.getByText("María González")).toHaveCount(0);

    await page.goto("/cuentas");
    expect(await page.getByText("Cobrado (señas + entregas)").locator("..").innerText()).toBe(entregado);
    await page.goto("/atencion");
    await page.getByRole("tab", { name: /Entregados/ }).click();
    await expect(page.locator("article")).toContainText("Cliente eliminado");
    await expect(page.locator("article")).not.toContainText("María");
  });
});
