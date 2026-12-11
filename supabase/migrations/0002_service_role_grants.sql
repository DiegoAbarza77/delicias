-- Delicias PiliPili — permisos del servidor (ejecutar DESPUÉS de 0001_init.sql)
--
-- Supabase ya no concede automáticamente permisos sobre las tablas nuevas a los roles de la API.
-- En 0001 se le quitaron a `anon` y `authenticated` (la llave pública); aquí se le dan SOLO a
-- `service_role`, que es el rol de la llave secreta y únicamente lo usa el servidor.
--
-- `anon` y `authenticated` siguen SIN ningún permiso: la llave pública no puede leer ni escribir nada.

grant usage on schema public to service_role;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Para tablas que se creen más adelante con migraciones futuras:
alter default privileges in schema public grant all on tables    to service_role;
alter default privileges in schema public grant all on sequences to service_role;
