import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { authenticate, loginWithPin, logout } from "../src/server/auth.ts";
import { ConfigError, loadConfig, type AppConfig } from "../src/server/config.ts";
import { safeEqual, signToken, verifyToken } from "../src/server/crypto.ts";
import { POLICY } from "../src/server/ratelimit.ts";
import { createMemoryStore } from "../src/server/store/memory.ts";

const SECRET = "x".repeat(40);
const cfg: AppConfig = { dataStore: "memory", attendancePin: "246810", chefPin: "135790", sessionSecret: SECRET, supabaseUrl: null, serviceRoleKey: null, production: false };
const T0 = Date.parse("2026-12-11T12:00:00Z");

describe("loadConfig", () => {
  const good = { SESSION_SECRET: SECRET, ATTENDANCE_PIN: "246810", CHEF_PIN: "135790" };
  it("acepta una configuración válida (memory por defecto fuera de producción)", () => assert.equal(loadConfig(good).dataStore, "memory"));
  it("rechaza secreto corto, PIN corto/no numérico y PIN repetido", () => {
    assert.throws(() => loadConfig({ ...good, SESSION_SECRET: "corto" }), ConfigError);
    assert.throws(() => loadConfig({ ...good, ATTENDANCE_PIN: "1234" }), ConfigError);
    assert.throws(() => loadConfig({ ...good, CHEF_PIN: "12ab56" }), ConfigError);
    assert.throws(() => loadConfig({ ...good, CHEF_PIN: "246810" }), ConfigError);
  });
  it("en producción exige DATA_STORE explícito (falla cerrado)", () => {
    assert.throws(() => loadConfig({ ...good, NODE_ENV: "production" }), ConfigError);
    assert.equal(loadConfig({ ...good, NODE_ENV: "production", DATA_STORE: "memory" }).production, true);
  });
  it("en Vercel no permite el almacenamiento en memoria (perdería datos y sesiones)", () => {
    assert.throws(() => loadConfig({ ...good, NODE_ENV: "production", DATA_STORE: "memory", VERCEL: "1" }), ConfigError);
    assert.equal(loadConfig({ ...good, NODE_ENV: "production", DATA_STORE: "supabase", VERCEL: "1", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" }).dataStore, "supabase");
  });
  it("con supabase exige URL https y llave de servicio", () => {
    assert.throws(() => loadConfig({ ...good, DATA_STORE: "supabase" }), ConfigError);
    assert.throws(() => loadConfig({ ...good, DATA_STORE: "supabase", NEXT_PUBLIC_SUPABASE_URL: "http://x.co", SUPABASE_SERVICE_ROLE_KEY: "k" }), ConfigError);
    assert.equal(loadConfig({ ...good, DATA_STORE: "supabase", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" }).dataStore, "supabase");
  });
  it("los mensajes de error nombran variables pero NUNCA incluyen sus valores", () => {
    try {
      loadConfig({ SESSION_SECRET: "secreto-corto-visible", ATTENDANCE_PIN: "12ab", CHEF_PIN: "999" });
      assert.fail("debía lanzar");
    } catch (e) {
      const msg = (e as Error).message;
      assert.match(msg, /SESSION_SECRET/);
      assert.ok(!msg.includes("secreto-corto-visible") && !msg.includes("12ab") && !msg.includes("999"));
    }
  });
});

describe("tokens de sesión", () => {
  it("firma y verifica", () => assert.equal(verifyToken(signToken("abc123", SECRET), SECRET), "abc123"));
  it("rechaza token manipulado, con otro secreto o basura", () => {
    const t = signToken("abc123", SECRET);
    assert.equal(verifyToken(t.replace("abc123", "abc124"), SECRET), null);
    assert.equal(verifyToken(t, "y".repeat(40)), null);
    for (const junk of ["", ".", "sinpunto", "a.b.c", "x".repeat(500), ".firma"]) assert.equal(verifyToken(junk, SECRET), null);
  });
  it("safeEqual compara bien y no falla con largos distintos", () => {
    assert.equal(safeEqual("246810", "246810"), true);
    assert.equal(safeEqual("246810", "2468100"), false);
    assert.equal(safeEqual("", "246810"), false);
  });
});

describe("loginWithPin", () => {
  const attempt = (store: ReturnType<typeof createMemoryStore>, pin: unknown, role: unknown = "attendance", ip = "1.1.1.1", now = T0) =>
    loginWithPin(store, cfg, { ip, role, pin }, now);

  it("PIN correcto → sesión con el rol correcto", async () => {
    const store = createMemoryStore();
    const r = await attempt(store, "246810");
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.role, "attendance");
      assert.deepEqual(await authenticate(store, cfg, r.token, T0 + 1000), { role: "attendance", idHash: (await authenticate(store, cfg, r.token, T0 + 1000))!.idHash });
    }
    const c = await attempt(store, "135790", "chef");
    assert.ok(c.ok && c.role === "chef");
  });

  it("el PIN de un rol no sirve para el otro", async () => {
    const store = createMemoryStore();
    assert.deepEqual(await attempt(store, "135790", "attendance"), { ok: false, status: 401 });
    assert.deepEqual(await attempt(store, "246810", "chef"), { ok: false, status: 401 });
  });

  it("rol o PIN inválidos (tipos raros) → 401 sin lanzar", async () => {
    const store = createMemoryStore();
    for (const [pin, role] of [[undefined, "chef"], [123456, "chef"], ["246810", "admin"], ["246810", null], ["246810", 7], [{ a: 1 }, "chef"], ["x".repeat(500), "chef"]] as const) {
      assert.deepEqual(await attempt(store, pin, role, `8.8.8.${Math.random()}`), { ok: false, status: 401 }); // IP distinta: aquí no se prueba el bloqueo
    }
  });

  it("en la base solo se guarda el HASH de la sesión, no el token", async () => {
    const store = createMemoryStore();
    const r = await attempt(store, "246810");
    assert.ok(r.ok);
    if (r.ok) {
      const sid = r.token.split(".")[0];
      const a = await authenticate(store, cfg, r.token, T0);
      assert.ok(a && a.idHash !== sid && !a.idHash.includes(sid));
    }
  });

  it("al 5.º fallo se bloquea la IP, incluso con el PIN correcto, y se levanta con el tiempo", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < POLICY.ipFreeFailures; i++) assert.equal((await attempt(store, "000000")).ok, false);
    const locked = await attempt(store, "246810"); // PIN correcto pero bloqueado
    assert.equal(locked.ok, false);
    assert.equal(!locked.ok && locked.status, 429);
    assert.ok(!locked.ok && locked.retryAfterS! > 0 && locked.retryAfterS! <= 30);
    assert.ok((await attempt(store, "246810", "attendance", "1.1.1.1", T0 + 31_000)).ok);
  });

  it("otra IP no queda bloqueada por los fallos de la primera", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < 5; i++) await attempt(store, "000000", "attendance", "6.6.6.6");
    assert.ok((await attempt(store, "246810", "attendance", "7.7.7.7")).ok);
  });

  it("el bloqueo crece con los fallos y tiene tope de 1 hora", async () => {
    const store = createMemoryStore();
    let now = T0;
    let last = 0;
    for (let i = 0; i < 30; i++) {
      const r = await attempt(store, "000000", "attendance", "2.2.2.2", now);
      if (!r.ok && r.status === 429) {
        now += (r.retryAfterS! + 1) * 1000; // espera y vuelve a fallar
        last = r.retryAfterS!;
        await attempt(store, "000000", "attendance", "2.2.2.2", now);
      }
    }
    assert.ok(last <= 3600 && last > 30);
  });

  it("un acierto borra el contador de fallos de esa IP", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < 4; i++) await attempt(store, "000000");
    assert.ok((await attempt(store, "246810")).ok);
    for (let i = 0; i < 4; i++) await attempt(store, "000000");
    assert.ok((await attempt(store, "246810")).ok); // sigue sin bloqueo
  });

  it("ataque distribuido: 50 fallos desde IPs distintas bloquean TODOS los inicios de sesión", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < POLICY.globalMax; i++) await attempt(store, "000000", "attendance", `10.0.0.${i}`);
    const r = await attempt(store, "246810", "attendance", "9.9.9.9");
    assert.equal(!r.ok && r.status, 429);
    assert.ok((await attempt(store, "246810", "attendance", "9.9.9.9", T0 + POLICY.globalLockMs + 1000)).ok);
  });
});

describe("authenticate / logout", () => {
  async function session() {
    const store = createMemoryStore();
    const r = await loginWithPin(store, cfg, { ip: "1.1.1.1", role: "chef", pin: "135790" }, T0);
    assert.ok(r.ok);
    return { store, token: r.ok ? r.token : "" };
  }
  it("sin cookie o con cookie inventada → null", async () => {
    const { store } = await session();
    assert.equal(await authenticate(store, cfg, undefined, T0), null);
    assert.equal(await authenticate(store, cfg, "inventada.firma", T0), null);
  });
  it("cookie con firma válida pero sesión inexistente → null", async () => {
    const store = createMemoryStore();
    assert.equal(await authenticate(store, cfg, signToken("noexiste", SECRET), T0), null);
  });
  it("vence a los 30 días (tope absoluto)", async () => {
    const { store, token } = await session();
    // Usándola cada ~10 días la inactividad nunca vence, pero el tope absoluto igual corta.
    for (const d of [10, 20, 29]) assert.ok(await authenticate(store, cfg, token, T0 + d * 86_400_000), `día ${d}`);
    assert.equal(await authenticate(store, cfg, token, T0 + 31 * 86_400_000), null);
  });
  it("vence por 14 días de inactividad", async () => {
    const { store, token } = await session();
    assert.equal(await authenticate(store, cfg, token, T0 + 15 * 86_400_000), null);
  });
  it("cerrar sesión la invalida de verdad en el servidor", async () => {
    const { store, token } = await session();
    assert.ok(await authenticate(store, cfg, token, T0));
    await logout(store, cfg, token, T0 + 1);
    assert.equal(await authenticate(store, cfg, token, T0 + 2), null);
  });
  it("cambiar SESSION_SECRET invalida todas las sesiones (revocación de emergencia)", async () => {
    const { store, token } = await session();
    assert.equal(await authenticate(store, { ...cfg, sessionSecret: "z".repeat(40) }, token, T0), null);
  });
});
