import type { NextRequest } from "next/server";
import { SESSION_COOKIE, logout } from "@/server/auth";
import { assertSameOrigin, fail, json } from "@/server/http";
import { getRuntime } from "@/server/runtime";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { store, config } = await getRuntime();
    await logout(store, config, req.cookies.get(SESSION_COOKIE)?.value);
    const res = json({ ok: true });
    res.cookies.set({ name: SESSION_COOKIE, value: "", httpOnly: true, secure: config.production, sameSite: "strict", path: "/", maxAge: 0 });
    return res;
  } catch (e) {
    return fail(e);
  }
}
