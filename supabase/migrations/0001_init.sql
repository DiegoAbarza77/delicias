-- Delicias PiliPili — esquema inicial (Fase 2)
-- Ejecutar en el SQL Editor de Supabase (o con `supabase db push`) sobre un proyecto NUEVO.
--
-- Principios:
--  * RLS activado en TODAS las tablas y SIN políticas: la llave anónima (pública) no puede leer ni
--    escribir nada. Solo el servidor, con la llave de servicio, accede a los datos.
--  * Dinero en enteros (pesos chilenos, sin decimales).
--  * Datos personales del cliente (nombre, teléfono) aislados en `customers`; los análisis y
--    modelos usan la vista `analytics_orders`, que no los incluye.
--  * Buckets de fotos PRIVADOS: se sirven con URL firmadas temporales.

-- ============================== tablas ==============================

create table public.customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 80),
  phone      text not null unique check (phone ~ '^\+?[0-9]{7,15}$'),
  created_at timestamptz not null default now()
);

create table public.orders (
  id                       uuid primary key default gen_random_uuid(),
  customer_id              uuid not null references public.customers(id) on delete restrict,
  delivery_at              timestamptz not null,
  delivery_type            text not null check (delivery_type in ('pickup', 'delivery')),
  delivery_address         text check (char_length(delivery_address) <= 200),
  delivery_fee             integer not null default 0 check (delivery_fee between 0 and 100000000),
  product_title            text not null check (char_length(product_title) between 1 and 120),
  portions                 text check (char_length(portions) <= 60),
  flavor_details           text check (char_length(flavor_details) <= 300),
  dedication_text          text check (char_length(dedication_text) <= 200),
  allergies_notes          text check (char_length(allergies_notes) <= 300),
  reference_image_path     text,
  finished_image_path      text,
  status                   text not null default 'new'
                           check (status in ('new', 'preparing', 'decorating', 'ready', 'delivered')),
  total_price              integer not null check (total_price between 0 and 100000000),
  deposit_paid             integer not null default 0 check (deposit_paid between 0 and 100000000),
  balance_paid_at_delivery boolean not null default false,
  modified_since_chef_seen boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint deposit_not_above_total check (deposit_paid <= total_price + delivery_fee),
  constraint fee_only_for_delivery   check (delivery_type = 'delivery' or delivery_fee = 0)
);
create index orders_delivery_at_idx on public.orders (delivery_at);
create index orders_status_idx      on public.orders (status);
create index orders_customer_idx    on public.orders (customer_id);

create table public.order_notes (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  author_role text not null check (author_role in ('attendance', 'chef')),
  message     text not null check (char_length(message) between 1 and 500),
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index order_notes_order_idx on public.order_notes (order_id);

create table public.shopping_items (
  id               uuid primary key default gen_random_uuid(),
  item_name        text not null check (char_length(item_name) between 1 and 100),
  quantity         text not null check (char_length(quantity) between 1 and 40),
  urgency          text not null check (urgency in ('urgent', 'week')),
  status           text not null default 'pending' check (status in ('pending', 'bought')),
  related_order_id uuid references public.orders(id) on delete set null,
  cost             integer check (cost between 0 and 100000000),
  created_at       timestamptz not null default now(),
  bought_at        timestamptz
);
create index shopping_status_idx on public.shopping_items (status);

create table public.catalog_products (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 100),
  default_price   integer not null check (default_price between 0 and 100000000),
  default_details text check (char_length(default_details) <= 300),
  is_active       boolean not null default true,
  created_at      timestamptz not null default now()
);

create table public.expenses (
  id               uuid primary key default gen_random_uuid(),
  description      text not null check (char_length(description) between 1 and 120),
  amount           integer not null check (amount between 1 and 100000000),
  shopping_item_id uuid references public.shopping_items(id) on delete set null,
  expense_date     date not null,
  created_at       timestamptz not null default now()
);

-- Sesiones por dispositivo. Solo se guarda el HASH del identificador, nunca el identificador.
create table public.sessions (
  id_hash      text primary key,
  role         text not null check (role in ('attendance', 'chef')),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  revoked_at   timestamptz
);

-- Límite de intentos de PIN (por IP y global).
create table public.auth_attempts (
  key              text primary key,
  failures         integer not null default 0,
  first_failure_at timestamptz not null,
  locked_until     timestamptz
);

-- updated_at automático
create function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

-- ============================== vista para análisis ==============================
-- Sin nombre, teléfono, dirección ni textos libres (pueden contener datos personales).
-- `customer_id` es un identificador seudónimo: permite medir clientes recurrentes sin identificarlos.
create view public.analytics_orders with (security_invoker = true) as
select
  o.id,
  o.customer_id,
  o.created_at,
  o.delivery_at,
  o.delivery_type,
  o.product_title,
  o.portions,
  o.status,
  o.total_price,
  o.delivery_fee,
  o.deposit_paid,
  o.balance_paid_at_delivery,
  (o.reference_image_path is not null) as has_reference_image
from public.orders o;

-- ============================== seguridad ==============================

alter table public.customers        enable row level security;
alter table public.orders           enable row level security;
alter table public.order_notes      enable row level security;
alter table public.shopping_items   enable row level security;
alter table public.catalog_products enable row level security;
alter table public.expenses         enable row level security;
alter table public.sessions         enable row level security;
alter table public.auth_attempts    enable row level security;
-- (Sin políticas a propósito: anon y authenticated no pueden hacer nada. service_role omite RLS.)

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- ============================== fotos (Storage) ==============================
-- Buckets PRIVADOS, solo JPEG, máx. 2 MB. Sin políticas: solo el servidor accede.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('order-references', 'order-references', false, 2097152, array['image/jpeg']),
  ('finished-cakes',   'finished-cakes',   false, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
