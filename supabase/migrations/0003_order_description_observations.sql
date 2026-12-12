-- Delicias PiliPili — descripción y observaciones del pedido (ejecutar DESPUÉS de 0001 y 0002)
-- Dos textos libres opcionales. Se mantienen FUERA de la vista `analytics_orders` (pueden contener datos personales).

alter table public.orders
  add column if not exists description  text check (char_length(description)  <= 500),
  add column if not exists observations text check (char_length(observations) <= 500);
