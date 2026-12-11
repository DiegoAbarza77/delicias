import type { NextRequest } from "next/server";
import { z } from "zod";
import { SESSION_COOKIE, loginWithPin } from "@/server/auth";
import { assertSameOrigin, clientIp, fail, json, readJson } from "@/server/http";
import { getRuntime } from "@/server/runtime";

export const dynamic = "force-dynamic";
const body = z.object({ role: z.unknown(), pin: z.unknown() });

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const input = body.parse(await readJson(req, 1024));
    const { store, config } = await getRuntime();
    const r = await loginWithPin(store, config, { ip: clientIp(req), role: input.role, pin: input.pin });
    if (!r.ok) {
      if (r.status === 429) {
        return json({ error: `Demasiados intentos. Espera ${r.retryAfterS} segundos.` }, 429, { "Retry-After": String(r.retryAfterS) });
      }
      return json({ error: "PIN incorrecto" }, 401); // mismo mensaje para rol inválido y PIN erróneo
    }
    const res = json({ ok: true, role: r.role });
    res.cookies.set({ name: SESSION_COOKIE, value: r.token, httpOnly: true, secure: config.production, sameSite: "strict", path: "/", maxAge: r.maxAge });
    return res;
  } catch (e) {
    return fail(e);
  }
}
