import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOrigin, fail, json, readJson, requireSession } from "@/server/http";
import { dispatch } from "@/server/service";

export const dynamic = "force-dynamic";
const envelope = z.object({ action: z.unknown(), input: z.unknown() });
const MAX_BODY = 3_000_000; // fotos comprimidas (~300 KB) con margen

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
    const { rt, auth } = await requireSession(req);
    const { action, input } = envelope.parse(await readJson(req, MAX_BODY));
    const result = await dispatch({ store: rt.store, role: auth.role, uid: randomUUID, now: () => new Date() }, action, input);
    void rt.store.notifyChanged().catch(() => {});
    return json({ ok: true, result });
  } catch (e) {
    return fail(e);
  }
}
