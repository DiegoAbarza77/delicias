import type { NextRequest } from "next/server";
import { fail, json, requireSession } from "@/server/http";
import { redactFor } from "@/server/service";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { rt, auth } = await requireSession(req);
    const state = await rt.store.readAll();
    return json({ role: auth.role, data: redactFor(auth.role, state) });
  } catch (e) {
    return fail(e);
  }
}
