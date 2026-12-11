import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { SESSION_COOKIE, authenticate, type AuthContext } from "./auth.ts";
import { ConfigError } from "./config.ts";
import { AppError } from "./errors.ts";
import { getRuntime, type Runtime } from "./runtime.ts";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

/** Defensa CSRF adicional a SameSite=Strict: en peticiones que modifican datos, el origen debe ser este mismo sitio. */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  let ok = false;
  try {
    ok = !!origin && !!host && new URL(origin).host === host;
  } catch {}
  if (!ok) throw new AppError(403, "Origen no permitido");
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) throw new AppError(415, "Tipo de contenido no permitido");
}

export async function readJson(req: NextRequest, maxBytes: number): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new AppError(413, "La solicitud es demasiado grande");
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError(413, "La solicitud es demasiado grande");
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, "JSON inválido");
  }
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip") || "unknown";
}

/** Convierte cualquier error en una respuesta segura: el detalle interno solo va al registro del servidor. */
export function fail(e: unknown) {
  if (e instanceof AppError) return json({ error: e.message }, e.status);
  if (e instanceof ZodError) return json({ error: e.issues[0]?.message ?? "Datos inválidos" }, 400);
  if (e instanceof ConfigError) {
    console.error("[config]", e.problems.join("; "));
    return json({ error: "El Modo Negocio no está configurado en este servidor" }, 503);
  }
  console.error("[error]", e instanceof Error ? e.message : "desconocido");
  return json({ error: "Error interno. Intenta de nuevo." }, 500);
}

/** Exige una sesión válida; si no, 401. */
export async function requireSession(req: NextRequest): Promise<{ rt: Runtime; auth: AuthContext }> {
  const rt = await getRuntime();
  const auth = await authenticate(rt.store, rt.config, req.cookies.get(SESSION_COOKIE)?.value);
  if (!auth) throw new AppError(401, "Sesión no válida");
  return { rt, auth };
}
