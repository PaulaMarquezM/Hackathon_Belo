-- Las órdenes simuladas pertenecen al navegador que las envió.
create table public.recibos_ordenes (
  id uuid primary key,
  historial_id uuid not null,
  creado_en timestamptz not null,
  instruccion text not null check (char_length(instruccion) between 3 and 500),
  resultado jsonb not null
);

create index recibos_ordenes_historial_idx on public.recibos_ordenes (historial_id, creado_en desc);
alter table public.recibos_ordenes enable row level security;
revoke all on public.recibos_ordenes from public, anon, authenticated;
grant insert, select on public.recibos_ordenes to service_role;
