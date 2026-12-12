# Seguridad: modelo de amenazas y lista de verificación

Refleja el **estado real** (con evidencia), no solo lo previsto. Ninguna aplicación es "invulnerable":
esto lista qué se comprobó, qué no, y qué riesgos quedan.

Leyenda: ✔ comprobado con prueba · ◐ parcial / depende de configuración externa · ✘ pendiente

## 1. Qué protegemos y de quién
| Activo | Quién querría tocarlo | Impacto |
|---|---|---|
| Nombres, teléfonos y direcciones de clientes | curioso, competidor, atacante externo | privacidad, confianza |
| Montos (precios, señas, cuentas) | Cocina/curiosos, atacante | confidencialidad del negocio |
| Acceso de Atención (permite todo) | quien adivine o robe el PIN | total |
| Llave secreta de Supabase | quien acceda al repositorio/Vercel/logs | total sobre la base |
| Fotos de pedidos | atacante externo | privacidad |

Fuera de alcance (no se guarda): tarjetas, datos bancarios, contraseñas de personas.

## 2. Amenazas y defensas (STRIDE resumido)
| Amenaza | Defensa | Evidencia |
|---|---|---|
| **S** Adivinar el PIN | PIN 6–12 dígitos, bloqueo por IP desde el 5.º fallo (30 s → 1 h) y bloqueo global (50 fallos/10 min), no se evalúa el PIN durante un bloqueo | ✔ `tests/server-auth.test.ts`, `e2e/business.spec.ts`, probado con Supabase real |
| **S** Robar/falsificar la sesión | Token de 256 bits firmado (HMAC); en la base solo su hash; cookie `httpOnly` + `SameSite=Strict` + `Secure`; revocación al salir | ✔ pruebas unitarias y de navegador |
| **T** Cliente manipula montos/estados/roles | Todo se valida y decide en el servidor; enteros; Cocina solo avanza un paso; autor de notas sale de la sesión; restricciones `CHECK` en la base | ✔ tests de servicio y de base real |
| **T** CSRF | `SameSite=Strict` + verificación de `Origin` + `Content-Type: application/json` | ✔ e2e |
| **R** Negar acciones | — | ✘ no hay registro de auditoría de acciones (ver §4) |
| **I** Cocina ve datos de cobro | El servidor no envía precios, señas, teléfonos, direcciones, catálogo ni gastos a Cocina | ✔ unitaria, e2e y con Supabase real |
| **I** Llave pública lee/escribe la base | RLS activado sin políticas; sin permisos para `anon`/`authenticated`; buckets privados | ✔ `scripts/verify-supabase.mjs` (12 comprobaciones) |
| **I** Errores con detalles internos | Mensajes genéricos al cliente; detalle solo en el registro del servidor | ✔ e2e |
| **I** Fotos con metadatos (GPS) | Se recomprimen en el navegador (se pierden EXIF) y el servidor exige JPEG real | ✔ unitarias; ◐ recompresión solo del lado del cliente |
| **D** Fuerza bruta/abuso | Bloqueos de PIN; límite de tamaño de petición (3 MB) y de foto (1,5 MB) | ✔ |
| **D** Bloqueo global usado para molestar | Solo frena **nuevos** inicios de sesión 5 min | ◐ riesgo aceptado, ver §4 |
| **E** Usuario gana permisos | Un solo punto de autorización (`service.ts`); permiso antes que validación | ✔ unitarias |
| XSS | React escapa; CSP con nonce y sin `unsafe-inline` ni `unsafe-eval`; HTML inyectado no ejecuta | ✔ e2e (CSP y XSS) |
| Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY` | ✔ |
| Cadena de suministro | pnpm + lockfile, `pnpm audit` limpio, dependencias mínimas e informadas, scripts de instalación desactivados | ◐ `audit` no detecta paquetes recién comprometidos |
| Secretos filtrados | `.env*` ignorado por Git; el código no contiene claves; los scripts ocultan valores | ✔ búsqueda; ◐ sin escáner dedicado (Gitleaks) |

## 3. Lista de verificación
- [x] Toda ruta privada exige sesión y comprueba rol (`/api/data`, `/api/actions`)
- [x] Nada de roles/ids de usuario confiados al cliente
- [x] Validación en el servidor con zod; consultas con el cliente de Supabase (sin SQL concatenado)
- [x] Cabeceras: CSP, HSTS (bajo HTTPS), COOP, CORP, nosniff, XFO, Referrer-Policy, Permissions-Policy
- [x] `Cache-Control: no-store` en la API
- [x] Cookie de sesión `httpOnly`, `SameSite=Strict`, `Secure` en producción
- [x] RLS sin políticas; permisos solo a `service_role`; buckets privados con URL firmadas
- [x] Dinero en enteros; cálculos en el servidor
- [x] Falla cerrado si falta configuración; no arranca con `memory` en Vercel
- [x] Pruebas: 121 unitarias, 65 de navegador, 53 contra Supabase real (incluye la supresión de datos de clientes). Antes: 101 unitarias, 54 de navegador, verificación contra Supabase real (46)
- [x] Análisis estático local: ESLint (`pnpm lint`) con reglas de Next/React/TypeScript y `eslint-plugin-security`; 0 errores, 0 avisos
- [x] Revisión manual de secretos en el repositorio y el historial (sin llaves; `.env.local` ignorado); `pnpm audit` sin vulnerabilidades
- [ ] Escáner automático de secretos (Gitleaks/GitHub) y CodeQL — **pendiente (necesita el repositorio en GitHub)**
- [ ] Protección de la rama principal, alertas de dependencias y escaneo de secretos en GitHub — **pendiente (no hay repo)**
- [x] Herramienta de respaldo y restauración (`pnpm backup`, `scripts/restore-supabase.mjs`) con verificación de integridad y pruebas automáticas
- [ ] Restauración probada **en un proyecto de Supabase de prueba** y respaldos programados/cifrados — **pendiente (depende de ti)**
- [x] Página pública `/privacidad` y herramienta **Clientes** (exportar copia de los datos y anonimizar a una persona), verificadas contra Supabase real
- [ ] Completar los datos del responsable y los plazos en `src/lib/privacy.ts` y revisión legal del aviso — **pendiente (depende de ti)**
- [ ] Prueba en celular físico (cámara, WhatsApp) — **pendiente**

## 4. Riesgos residuales (no resueltos)
1. **PIN compartido por rol**: más débil que cuentas individuales; quien lo conozca ve todo lo de ese rol. Mitigado
   con bloqueo y PIN largo, no eliminado. Mejora futura: cuentas por persona o MFA.
2. **Sin auditoría de acciones** (quién borró/cambió qué). Como no hay usuarios individuales, solo se sabría el rol.
3. **Sin lista ni revocación individual de dispositivos**; la revocación de emergencia es rotar `SESSION_SECRET`.
4. **Bloqueo global** permite que un atacante impida *nuevos* ingresos durante 5 min repitiendo fallos.
5. **IP del cliente** tomada de `X-Forwarded-For`: correcto en Vercel; falsificable si el servidor se expusiera
   directo a internet sin proxy.
6. **Aviso en tiempo real** por un canal público sin datos: cualquiera con la llave publicable puede *escuchar* que
   "algo cambió" (no el qué), y no se verificó en un navegador real; la sincronización por consulta cada 10 s cubre.
7. **Datos personales para análisis/ML**: seudonimización (`customer_id`), no anonimización (ver decisión 0002).
8. **Strict-dynamic** no frena a un atacante que ya ejecuta JavaScript en la página (ver decisión 0003).

## 5. Si hay un incidente
1. Cambia `SESSION_SECRET` y los PIN en Vercel y redespliega (cierra todas las sesiones).
2. Si pudo filtrarse la llave secreta de Supabase: regenérala en Supabase, actualiza Vercel, revisa los logs de Supabase.
3. Revisa pedidos y gastos recientes por cambios que no reconozcas; restaura desde el respaldo si hace falta.
4. Anota qué pasó y qué se cambió (en `docs/decisions/`).
