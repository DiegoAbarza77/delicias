import type { Store } from "./store/types.ts";

// Límite de intentos de PIN, persistente (vive en el Store, no en la memoria del proceso,
// porque en Vercel cada petición puede caer en una instancia distinta).
export const POLICY = {
  ipFreeFailures: 5, // al 5.º fallo seguido se bloquea esa IP
  ipBaseLockMs: 30_000, // 30 s, y se duplica con cada fallo extra
  ipMaxLockMs: 3_600_000, // tope: 1 h
  ipWindowMs: 3_600_000, // sin fallos durante 1 h, se olvida
  globalMax: 50, // fallos desde cualquier IP dentro de la ventana…
  globalWindowMs: 600_000, // …de 10 min bloquean TODOS los inicios de sesión…
  globalLockMs: 300_000, // …durante 5 min (frena ataques distribuidos; no afecta sesiones ya abiertas)
};

export const ipKey = (ip: string) => `ip:${ip.slice(0, 64)}`;
export const GLOBAL_KEY = "global";

/** Milisegundos que faltan para que se levante el bloqueo (0 = sin bloqueo). */
export async function lockRemainingMs(store: Store, key: string, now: number): Promise<number> {
  const rec = await store.getAttempt(key);
  if (!rec?.locked_until) return 0;
  return Math.max(0, Date.parse(rec.locked_until) - now);
}

export async function recordFailure(store: Store, kind: "ip" | "global", key: string, now: number): Promise<void> {
  const windowMs = kind === "ip" ? POLICY.ipWindowMs : POLICY.globalWindowMs;
  const prev = await store.getAttempt(key);
  const fresh = !prev || now - Date.parse(prev.first_failure_at) > windowMs;
  let failures = (fresh ? 0 : prev!.failures) + 1;
  let firstFailureAt = fresh ? new Date(now).toISOString() : prev!.first_failure_at;
  let lockedUntil: string | null = fresh ? null : prev!.locked_until;

  if (kind === "ip" && failures >= POLICY.ipFreeFailures) {
    const lock = Math.min(POLICY.ipBaseLockMs * 2 ** (failures - POLICY.ipFreeFailures), POLICY.ipMaxLockMs);
    lockedUntil = new Date(now + lock).toISOString();
  }
  if (kind === "global" && failures >= POLICY.globalMax) {
    lockedUntil = new Date(now + POLICY.globalLockMs).toISOString();
    failures = 0;
    firstFailureAt = new Date(now).toISOString();
  }
  await store.putAttempt({ key, failures, first_failure_at: firstFailureAt, locked_until: lockedUntil });
}
