# Desplegar en Vercel (Fase 3)

> **Estado:** guía escrita y probada solo en local. **Nada se ha desplegado.** No se publica sin tu autorización
> expresa. Antes de desplegar, completa la lista "Antes de publicar" del final.

## 0. Antes de empezar
- Código en un repositorio (GitHub). Vercel despliega desde ahí en cada cambio de la rama principal.
- Proyecto de Supabase ya creado, con `0001_init.sql` y `0002_service_role_grants.sql` ejecutados y verificado con
  `scripts/verify-supabase.mjs` (ver `SUPABASE_SETUP.md`).
- Dos cosas a revisar en los planes (pueden cambiar, confírmalo en sus páginas): los planes gratuitos de Vercel
  suelen limitarse a uso **no comercial**, y Supabase gratuito **pausa** proyectos inactivos. Para un negocio real
  conviene un plan de pago en ambos.

## 1. Importar el proyecto
1. En vercel.com: **Add New → Project** y elige el repositorio.
2. Framework: **Next.js** (se detecta solo). El gestor de paquetes se detecta por `pnpm-lock.yaml`.
3. **Región de las funciones:** Settings → Functions → elige la más cercana a tu proyecto de Supabase (la región
   de Supabase está en su panel). Si difieren, cada petición paga la latencia entre ambas.

## 2. Variables de entorno (Settings → Environment Variables)
Define estas **solo para el entorno Production**. Marca como **Sensitive** las que dicen "secreta".

| Variable | Valor | Tipo |
|---|---|---|
| `DATA_STORE` | `supabase` (con `memory` la app se niega a arrancar en Vercel) | pública |
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto | pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | llave publicable | pública |
| `SUPABASE_SERVICE_ROLE_KEY` | llave secreta | **secreta** |
| `SESSION_SECRET` | cadena aleatoria ≥ 32 caracteres, **distinta** a la de tu PC | **secreta** |
| `ATTENDANCE_PIN` | PIN de Atención, **distinto** al de desarrollo | **secreta** |
| `CHEF_PIN` | PIN de Cocina | **secreta** |
| `NEXT_PUBLIC_SITE_URL` | (opcional) dirección pública de la app, sin barra final. Añade el enlace al aviso de privacidad en el mensaje de confirmación | pública |

- **No** definas estas variables en *Preview* ni *Development*. Así, las vistas previas de ramas no pueden tocar datos
  reales: sin variables, el Modo Negocio responde 503 (falla cerrado). Si quieres previews funcionales, usa un
  proyecto de Supabase aparte.
- Usa PIN y `SESSION_SECRET` **distintos** a los de tu `.env.local`.
- Activa **Deployment Protection** (Settings → Deployment Protection) para que las previews no sean públicas.

## 3. Dominio y HTTPS
- Vercel entrega HTTPS automático. La app añade `Strict-Transport-Security` y `upgrade-insecure-requests` solo cuando
  detecta HTTPS.
- Si usas dominio propio, agrégalo en Settings → Domains y sigue las instrucciones de DNS.

## 4. Verificación después de desplegar (con datos ficticios)
1. `curl -I https://TU-DOMINIO/` debe mostrar: `content-security-policy` (con `nonce-`), `strict-transport-security`,
   `x-frame-options: DENY`, `cross-origin-opener-policy`, `x-content-type-options: nosniff` y **no** `x-powered-by`.
2. Entrar con cada PIN; un PIN incorrecto da "PIN incorrecto"; 5 fallos seguidos bloquean.
3. Crear un pedido con foto, abrir la app como Cocina en otro dispositivo y ver el cambio en ≤ 10 s.
4. En Cocina, ninguna pantalla muestra precios (revisa también la pestaña Network del navegador).
5. Desde tu PC, con el `.env.local` de **producción** o el de desarrollo si comparten proyecto de Supabase:
   `node --env-file=.env.local scripts/verify-supabase.mjs --yes` (crea y borra datos `ZZ-PRUEBA`).
6. En Supabase → Logs, confirma que no hay errores repetidos.

## 5. Operación
- **Revertir un despliegue:** Vercel → Deployments → el anterior → **Instant Rollback**.
- **Cambiar un PIN:** cambia `ATTENDANCE_PIN`/`CHEF_PIN` en Vercel y vuelve a desplegar. Las sesiones abiertas siguen
  vivas hasta que venzan; para cerrarlas todas, cambia también `SESSION_SECRET`.
- **Dispositivo perdido:** rota `SESSION_SECRET` (cierra TODAS las sesiones) y cambia los PIN.
- **Llave secreta de Supabase filtrada:** regenérala en Supabase (Project Settings → API), actualiza
  `SUPABASE_SERVICE_ROLE_KEY` en Vercel y redespliega. Revisa los logs de Supabase por accesos extraños.
- **Respaldos:** activa y **prueba la restauración** de los respaldos de Supabase antes de tener clientes reales.

## 6. Antes de publicar (lista de verificación)
- [ ] Autorización expresa de la persona responsable para publicar.
- [ ] Respaldo de Supabase activo y restauración probada.
- [ ] Aviso de privacidad y política de retención de datos de clientes definidos (borrador y página `/privacidad` listos; faltan tus datos y plazos en `src/lib/privacy.ts`).
- [ ] PIN y `SESSION_SECRET` de producción distintos a los de desarrollo, guardados en un gestor de contraseñas.
- [ ] Variables solo en *Production*, secretas marcadas como Sensitive, Deployment Protection activa.
- [x] `pnpm audit`, `pnpm test`, `pnpm test:e2e` y `scripts/verify-supabase.mjs` en verde (revisión del 12-dic-2026: 121 unitarias, 65 de navegador, 53 contra Supabase real, 0 vulnerabilidades). Repetir sobre el commit final a publicar.
- [ ] Prueba en un celular real (cámara del chef, enlaces de WhatsApp).
