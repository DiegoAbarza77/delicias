import type { Role } from "../lib/types.ts";
import type { AppConfig } from "./config.ts";
import { hashSessionId, newSessionId, safeEqual, signToken, verifyToken } from "./crypto.ts";
import { GLOBAL_KEY, ipKey, lockRemainingMs, recordFailure } from "./ratelimit.ts";
import type { Store } from "./store/types.ts";

export const SESSION_COOKIE = "pp_session";
export const SESSION_MAX_AGE_S = 30 * 24 * 3600; // tope absoluto: 30 días
const IDLE_LIMIT_MS = 14 * 24 * 3600 * 1000; // 14 días sin usar el dispositivo → se cierra
const TOUCH_EVERY_MS = 3600 * 1000;

export type LoginResult =
  | { ok: true; role: Role; token: string; maxAge: number }
  | { ok: false; status: 401 | 429; retryAfterS?: number };

export async function loginWithPin(
  store: Store,
  config: AppConfig,
  input: { ip: string; role: unknown; pin: unknown },
  now = Date.now(),
): Promise<LoginResult> {
  const ip = ipKey(input.ip);
  // 1) Bloqueos: mientras dure uno NO se evalúa el PIN (así no se puede seguir adivinando).
  const wait = Math.max(await lockRemainingMs(store, ip, now), await lockRemainingMs(store, GLOBAL_KEY, now));
  if (wait > 0) return { ok: false, status: 429, retryAfterS: Math.ceil(wait / 1000) };

  const role = input.role === "attendance" || input.role === "chef" ? input.role : null;
  const pin = typeof input.pin === "string" && input.pin.length <= 32 ? input.pin : null;
  const expected = role === "chef" ? config.chefPin : config.attendancePin;
  // Se compara siempre (aunque el rol o el PIN sean inválidos) para no variar los tiempos.
  const match = safeEqual(pin ?? "", expected);

  if (!role || pin === null || !match) {
    await recordFailure(store, "ip", ip, now);
    await recordFailure(store, "global", GLOBAL_KEY, now);
    return { ok: false, status: 401 };
  }

  await store.deleteAttempt(ip);
  const sid = newSessionId();
  const created = new Date(now).toISOString();
  await store.createSession({
    id_hash: hashSessionId(sid),
    role,
    created_at: created,
    last_seen_at: created,
    expires_at: new Date(now + SESSION_MAX_AGE_S * 1000).toISOString(),
    revoked_at: null,
  });
  return { ok: true, role, token: signToken(sid, config.sessionSecret), maxAge: SESSION_MAX_AGE_S };
}

export interface AuthContext {
  role: Role;
  idHash: string;
}

/** Valida la cookie: firma, existencia, revocación, vencimiento absoluto y por inactividad. */
export async function authenticate(
  store: Store,
  config: AppConfig,
  cookieValue: string | undefined,
  now = Date.now(),
): Promise<AuthContext | null> {
  if (!cookieValue) return null;
  const sid = verifyToken(cookieValue, config.sessionSecret);
  if (!sid) return null;
  const idHash = hashSessionId(sid);
  const s = await store.getSession(idHash);
  if (!s || s.revoked_at) return null;
  if (Date.parse(s.expires_at) <= now) return null;
  if (now - Date.parse(s.last_seen_at) > IDLE_LIMIT_MS) return null;
  if (now - Date.parse(s.last_seen_at) > TOUCH_EVERY_MS) await store.touchSession(idHash, new Date(now).toISOString());
  return { role: s.role, idHash };
}

export async function logout(store: Store, config: AppConfig, cookieValue: string | undefined, now = Date.now()) {
  const sid = cookieValue ? verifyToken(cookieValue, config.sessionSecret) : null;
  if (sid) await store.revokeSession(hashSessionId(sid), new Date(now).toISOString());
}
