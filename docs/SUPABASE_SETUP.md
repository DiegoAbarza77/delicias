# Conectar Supabase (Fase 2)

> **Estado:** el código de `src/server/store/supabase.ts` y `supabase/migrations/0001_init.sql` está escrito
> pero **NO se ha ejecutado contra un proyecto real de Supabase**. Las reglas de negocio sí están probadas
> (con `MemoryStore`); lo que falta verificar es el contacto real con la base. Sigue estos pasos y revisa la
> lista de verificación del final antes de usar datos reales.

## 1. Crear el proyecto
1. En supabase.com crea un proyecto **nuevo** (elige una región cercana, p. ej. São Paulo).
2. Guarda la contraseña de la base de datos en tu gestor de contraseñas (no la necesita la app).

## 2. Crear las tablas
1. Abre **SQL Editor → New query**.
2. Pega todo el contenido de `supabase/migrations/0001_init.sql` y ejecútalo. **Después**, en una consulta nueva, ejecuta también `supabase/migrations/0002_service_role_grants.sql` (da al servidor los permisos que Supabase ya no concede solo). Luego, cada migración posterior en orden (`0003_order_description_observations.sql`, …): cada vez que se añada una `000N_*.sql`, hay que ejecutarla en Supabase.
3. Debe terminar sin errores. Si falla, no sigas: revisa el mensaje.

## 3. Obtener las llaves (Project Settings → API)
| Variable | Dónde está | Tipo |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL | pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `anon` / publishable key | pública (inofensiva por RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` / secret key | **SECRETA** |

Ponlas en `.env.local` (ver `.env.example`). La llave de servicio **nunca** va en chats, commits ni variables `NEXT_PUBLIC_*`.
Con `DATA_STORE=supabase` el servidor se niega a arrancar si falta alguna.

## 4. Realtime (opcional; la app se sincroniza igual cada 10 s)
Los avisos de cambio viajan por un canal público `pp-changes` que **no transporta datos**, solo "algo cambió".
No hace falta activar nada más. Si falla, la consulta periódica cubre la sincronización.

## 5. Lista de verificación (hacerla con datos FICTICIOS)
- [ ] En Table Editor, todas las tablas muestran **RLS enabled** y ninguna tiene políticas.
- [ ] En Storage, los buckets `order-references` y `finished-cakes` son **privados**.
- [ ] Con la llave anónima, `GET {URL}/rest/v1/orders` devuelve vacío o error de permisos (nunca filas).
- [ ] Crear un pedido con foto desde la app: la foto se ve y su URL expira (firmada).
- [ ] `analytics_orders` no muestra nombre, teléfono ni dirección.
- [ ] Reiniciar el servidor NO borra los datos.
- [ ] Un segundo dispositivo ve los cambios en ≤ 10 s (o al instante si Realtime funciona).

## Pendiente conocido
- Retención de datos personales y fotos de clientes: sin definir (ver `Important.md`).
- Respaldos: además de los de Supabase, hay una copia propia (datos + fotos, con hashes SHA-256):
  - Respaldar: `pnpm backup` → crea `backups/<fecha>/` (ignorada por Git). **Contiene datos personales de clientes: guárdala cifrada y fuera del repositorio.**
  - Verificar: `node scripts/backup-supabase.mjs --verify backups/<fecha>`
  - Restaurar (primero en un proyecto de PRUEBA con las migraciones 0001–0003 ya ejecutadas, con su propio `.env.restore`):
    `node --env-file=.env.restore scripts/restore-supabase.mjs --from backups/<fecha>` (simulacro) y luego con `--yes`.
    Se niega a escribir si el destino ya tiene datos y comprueba al final que los conteos coinciden.
  - No se respaldan sesiones ni intentos de PIN (los dispositivos vuelven a iniciar sesión). Las migraciones se versionan en `supabase/migrations`.

## Verificación automática
Con el `.env.local` completo y las dos migraciones ejecutadas:

```
node --env-file=.env.local scripts/verify-supabase.mjs --yes
```
Crea datos ficticios marcados `ZZ-PRUEBA`, prueba el flujo completo, la seguridad de la llave pública y las
restricciones de la base, y luego lo borra todo. No imprime claves. Si el servidor no tiene permisos, se detiene
antes de escribir nada y dice qué migración falta.
