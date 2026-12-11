import { loadConfig, type AppConfig } from "./config.ts";
import { createMemoryStore } from "./store/memory.ts";
import type { Store } from "./store/types.ts";

export interface Runtime {
  config: AppConfig;
  store: Store;
}

const g = globalThis as unknown as { __ppRuntime?: Promise<Runtime> };

/** Una sola instancia por proceso (sobrevive a recargas en desarrollo). Falla cerrado si la configuración es inválida. */
export function getRuntime(): Promise<Runtime> {
  g.__ppRuntime ??= (async () => {
    const config = loadConfig(process.env);
    let store: Store;
    if (config.dataStore === "supabase") {
      store = (await import("./store/supabase.ts")).createSupabaseStore(config);
    } else {
      if (config.production) console.warn("[aviso] DATA_STORE=memory en producción: los datos se pierden al reiniciar.");
      store = createMemoryStore();
    }
    return { config, store };
  })().catch((e) => {
    g.__ppRuntime = undefined;
    throw e;
  });
  return g.__ppRuntime;
}
