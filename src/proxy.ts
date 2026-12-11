import { NextResponse, type NextRequest } from "next/server";

// Política de seguridad de contenido (CSP) con nonce: cada respuesta lleva un código aleatorio distinto y
// solo los scripts que lo traen se ejecutan. Aunque alguien lograra inyectar HTML, el navegador no correría su script.
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const https = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";

  // Supabase: las fotos llegan por URL firmadas de su dominio y el aviso en tiempo real usa WebSocket.
  let sb = "";
  let sbWs = "";
  try {
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    sb = u.origin;
    sbWs = `wss://${u.host}`;
  } catch {}

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `img-src 'self' blob: data: ${sb}`.trim(),
    `connect-src 'self' ${sb} ${sbWs}${dev ? " ws: http:" : ""}`.replace(/\s+/g, " ").trim(),
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    https ? "upgrade-insecure-requests" : "",
  ]
    .filter(Boolean)
    .join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);

  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  // HSTS solo sobre HTTPS (en http://localhost no tiene sentido y podría estorbar).
  if (https) res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
