// Levanta, para las pruebas de interfaz, servidores sobre el MISMO build.
//  Modo normal:        3200 sin configurar (Demo; Negocio debe fallar cerrado) + 3300 Negocio en memoria con PIN de prueba
//  E2E_SUPABASE=1:     solo 3300, con la configuración REAL del entorno (.env.local cargado por quien ejecuta) → usa Supabase
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const next = require.resolve("next/dist/bin/next");
const children = [];
const real = process.env.E2E_SUPABASE === "1";

const build = spawnSync(process.execPath, [next, "build"], { stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

function start(port, env) {
  const child = spawn(process.execPath, [next, "start", "-p", String(port)], { stdio: "inherit", env: { ...process.env, ...env } });
  children.push(child);
  return child;
}
async function ready(port) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`El servidor del puerto ${port} no arrancó`);
}

const stop = () => children.forEach((c) => c.kill());
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
process.on("exit", stop);

if (real) {
  if (process.env.DATA_STORE !== "supabase") throw new Error("E2E_SUPABASE=1 requiere DATA_STORE=supabase en el entorno");
  start(3300, {}); // usa las variables reales del entorno
  await ready(3300);
} else {
  // Valores ficticios de prueba (no son secretos reales).
  start(3300, { DATA_STORE: "memory", ATTENDANCE_PIN: "246810", CHEF_PIN: "135790", SESSION_SECRET: "e2e-only-secret-not-for-real-use-0123456789" });
  await ready(3300);
  start(3200, { DATA_STORE: "", ATTENDANCE_PIN: "", CHEF_PIN: "", SESSION_SECRET: "" }); // sin variables: debe negarse a funcionar
  await ready(3200);
}
await new Promise(() => {});
