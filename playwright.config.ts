import { defineConfig, devices } from "@playwright/test";

// Usa el Edge instalado en el equipo (no descarga navegadores). Vista de celular.
export default defineConfig({
  testDir: "./e2e",
  timeout: process.env.E2E_SUPABASE === "1" ? 60_000 : 30_000, // la base remota es más lenta
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    channel: "msedge",
    ...devices["Pixel 7"],
    screenshot: "only-on-failure",
    locale: "es-CL",
    timezoneId: "America/Santiago",
  },
  projects: [
    { name: "demo", testMatch: /app\.spec\.ts/, use: { baseURL: "http://localhost:3200" } },
    { name: "negocio", testMatch: /business\.spec\.ts/, use: { baseURL: "http://localhost:3300" } },
  ],
  webServer: {
    command: "node scripts/e2e-servers.mjs",
    url: process.env.E2E_SUPABASE === "1" ? "http://localhost:3300" : "http://localhost:3200",
    timeout: 300_000,
    reuseExistingServer: true,
  },
});
