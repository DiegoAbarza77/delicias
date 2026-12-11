# 0003 — CSP estricta con nonce y renderizado dinámico

Fecha: 2026-12-11 · Estado: aceptada · Relacionada con: 0001

## Contexto y problema
La app maneja datos de clientes y sesiones. Una política de contenido (CSP) limita qué código puede ejecutar el
navegador y reduce el daño de un fallo de inyección (XSS). La CSP sin nonce exige `'unsafe-inline'`, que anula
gran parte de su valor.

## Alternativas consideradas
| Opción | Ventaja | Desventaja |
|---|---|---|
| CSP con `'unsafe-inline'` en `next.config.ts` | Páginas estáticas, simple | Permite scripts inline: casi no frena un XSS |
| SRI experimental (hashes) | Estático y estricto | Experimental, puede cambiar |
| **CSP con nonce por petición (`src/proxy.ts`)** | Estricta (`strict-dynamic`, sin `unsafe-inline`) | Todas las páginas se renderizan en cada petición (sin caché estática) |

## Decisión
- `src/proxy.ts` genera un nonce por petición y fija `Content-Security-Policy`: `default-src 'self'`,
  `script-src 'self' 'nonce-…' 'strict-dynamic'`, `style-src 'self' 'nonce-…'`, `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`. En producción **sin** `unsafe-eval`.
- `connect-src` e `img-src` añaden solo el dominio de Supabase (URL firmadas de fotos y WebSocket de avisos).
- `HSTS` y `upgrade-insecure-requests` solo bajo HTTPS. COOP/CORP `same-origin`, `X-Frame-Options: DENY`.
- `src/app/layout.tsx` usa `await connection()` para renderizar por petición (requisito del nonce).
- Zod se configura con `jitless: true` (`src/lib/schemas.ts`): su compilación JIT prueba `new Function`, que una CSP
  estricta reporta como violación aunque la capture.
- En Vercel la app se niega a arrancar con `DATA_STORE=memory`.

## Consecuencias
- Costo: sin páginas estáticas ni caché de CDN. Para esta app (dos roles, tráfico bajo, páginas casi vacías de datos)
  es irrelevante.
- Pruebas: la CSP no tiene violaciones en el flujo completo (demo y negocio, incluido contra Supabase real), el HTML
  inyectado con `onerror` y `document.write` no ejecuta código, y las conexiones a otros dominios se bloquean.

## Riesgos residuales
- `strict-dynamic` permite scripts creados por código ya confiable (p. ej. `createElement('script')`): la CSP frena
  la inyección de **HTML**, no a un atacante que ya ejecuta JavaScript en la página.
- `style-src` con nonce no permite atributos `style=""` en el HTML: si se añaden más adelante hay que usar clases.
- Software externo (p. ej. antivirus que inyecta scripts) puede generar avisos de CSP en la consola del usuario;
  son bloqueos correctos y no afectan a la app.

## Cómo revertir
Borrar `src/proxy.ts` y quitar `await connection()` del layout; sin CSP las páginas vuelven a ser estáticas.
