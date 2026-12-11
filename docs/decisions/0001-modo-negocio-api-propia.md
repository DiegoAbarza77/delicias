# 0001 — Modo Negocio: API propia con sesión por PIN, sin acceso directo a la base

Fecha: 2026-12-11 · Estado: aceptada · Relacionada con: 0002

## Contexto y problema
La app la usan dos roles sin cuentas individuales (Atención y Cocina), posiblemente desde varios dispositivos,
y guardará datos de clientes. Si el navegador hablara directo con Supabase habría que abrir las tablas a la
llave pública (RLS con políticas), y Cocina podría recibir precios que solo se "ocultan" en pantalla.

## Alternativas consideradas
| Opción | Ventaja | Desventaja |
|---|---|---|
| Navegador → Supabase con políticas RLS | Menos código propio, Realtime directo | Sin cuentas por usuario es difícil expresar "Cocina no ve precios"; la llave pública queda con acceso a datos |
| **Navegador → `/api/*` (Next.js) → Supabase con llave de servicio** | Un solo punto de autorización; los datos se filtran en el servidor; tablas cerradas al público | Más código; sin Realtime con datos |
| Supabase Auth con correo | Cuentas reales | El negocio no usa correos; complejidad innecesaria |

## Decisión
- Las tablas tienen RLS activado **sin políticas**: la llave pública no accede a nada.
- Todo pasa por `/api/data` (lectura), `/api/actions` (escritura) y `/api/auth/*`.
- **Un solo punto de autorización** (`src/server/service.ts`): cada acción declara qué roles la pueden ejecutar
  y valida su entrada con zod. El permiso se revisa antes que la entrada. El autor de una nota y el rol salen
  de la sesión, jamás del cliente.
- **Cocina nunca recibe** precios, señas, teléfonos, direcciones, catálogo ni gastos (`redactFor`).
- Sesión: PIN por rol → cookie `httpOnly`, `SameSite=Strict`, `Secure` en producción, token de 256 bits firmado
  (HMAC); en la base solo su hash. Vence a los 30 días o tras 14 días sin uso. Cerrar sesión la revoca en el servidor.
- Límite de intentos persistente: bloqueo por IP desde el 5.º fallo (30 s, se duplica, tope 1 h) y bloqueo global
  de inicios de sesión tras 50 fallos en 10 min. Mientras hay bloqueo no se evalúa el PIN.
- CSRF: `SameSite=Strict` + verificación de `Origin` y `Content-Type: application/json`.
- Sincronización: Realtime solo emite "algo cambió" (sin datos) y cada pantalla recarga por la API; además hay
  consulta cada 10 s y al volver a la pestaña. La corrección no depende de Realtime.
- Fotos: el servidor valida que sean JPEG reales (firma) ≤ 1,5 MB y las guarda en buckets privados; el navegador
  recibe URL firmadas temporales. El cliente no puede fijar URL de imagen arbitrarias.
- Capa `Store` con dos implementaciones (`MemoryStore`, `SupabaseStore`): las reglas se prueban una vez.

## Consecuencias
- Si el servidor no está configurado, el Modo Negocio **falla cerrado** (503) y el registro nombra variables, nunca valores.
- Las pruebas del servidor (`tests/server-*.test.ts`) y de navegador (`e2e/business.spec.ts`) cubren permisos,
  privacidad de Cocina, CSRF, bloqueo, cookies y revocación.

## Riesgos residuales
- Un PIN de 6+ dígitos compartido por rol es una credencial débil comparada con cuentas individuales; el límite
  de intentos lo mitiga pero no lo elimina. Quien conozca el PIN de Atención ve todo.
- El bloqueo global permite que un atacante bloquee **nuevos** inicios de sesión (no los ya abiertos) durante 5 min.
- No hay lista de dispositivos ni revocación individual desde la interfaz. Revocación de emergencia: cambiar `SESSION_SECRET`.
- `X-Forwarded-For` se toma como IP del cliente: es correcto detrás de Vercel, pero **no** si el servidor se expone
  directo a internet sin proxy (un atacante podría falsear la IP y evadir el bloqueo por IP; el global sigue vigente).
- `SupabaseStore` y Realtime no se han probado contra un proyecto real.
- Sin CSP estricta todavía (Fase 3).

## Cómo revertir
Volver a servir solo el Modo Demo: no fijar `DATA_STORE`/PIN y la portada seguirá ofreciendo Demo; el Modo Negocio responderá 503.
