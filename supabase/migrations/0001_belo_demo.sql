-- Belo Permisos — esquema inicial de demo.
-- La cotización temporal permanece en el adapter mock o metadata de propuesta;
-- no se crea una sexta tabla.

create table public.propuestas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('pago', 'transferencia', 'conversion', 'inversion', 'congelar_tarjeta')),
  destino text not null check (char_length(destino) between 1 and 160),
  monto numeric(18, 6) not null check (monto > 0),
  moneda text not null check (moneda in ('USD', 'ARS', 'USDC')),
  motivo text not null check (char_length(motivo) between 1 and 500),
  agente text not null check (agente in ('orquestador', 'analista', 'suscripciones', 'seguridad', 'ahorro_inversion', 'sistema')),
  creada_en timestamptz not null,
  estado text not null check (estado in ('borrador', 'pendiente_evaluacion', 'bloqueada', 'requiere_revision', 'apta_para_cotizar', 'cotizada', 'aprobada_externamente', 'rechazada', 'expirada', 'ejecutada', 'cancelada')),
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null,
  tipo text not null check (tipo in ('ingreso', 'pago', 'transferencia', 'conversion', 'inversion', 'reembolso', 'comision')),
  destino text not null check (char_length(destino) between 1 and 160),
  comercio_normalizado text not null check (char_length(comercio_normalizado) between 1 and 160),
  monto numeric(18, 6) not null check (monto > 0),
  moneda text not null check (moneda in ('USD', 'ARS', 'USDC')),
  direccion text not null check (direccion in ('entrada', 'salida')),
  categoria text not null check (char_length(categoria) between 1 and 160),
  es_suscripcion boolean,
  propuesta_id uuid references public.propuestas(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.reglas (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('max_por_pago', 'max_diario_destinatario', 'destinatario_nuevo', 'subida_precio', 'tope_suscripciones_mes', 'saldo_minimo', 'inversion_autorizada')),
  parametros jsonb not null,
  activa boolean not null,
  origen_dilema_id text not null,
  creada_en timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.decisiones (
  id uuid primary key default gen_random_uuid(),
  propuesta_id uuid not null references public.propuestas(id) on delete restrict,
  decision text not null check (decision in ('permitir', 'preguntar', 'bloquear')),
  reglas_aplicadas jsonb not null,
  explicacion text not null check (char_length(explicacion) between 1 and 500),
  aprobada_por text,
  creada_en timestamptz not null,
  reevaluacion boolean not null,
  created_at timestamptz not null default now()
);

create table public.recibos (
  id uuid primary key default gen_random_uuid(),
  propuesta_id uuid not null references public.propuestas(id) on delete restrict,
  decision_id uuid not null references public.decisiones(id) on delete restrict,
  texto text not null check (char_length(texto) between 1 and 500),
  estado text not null check (estado in ('ejecutado', 'bloqueado', 'rechazado', 'expirado')),
  monto numeric(18, 6) not null check (monto > 0),
  moneda text not null check (moneda in ('USD', 'ARS', 'USDC')),
  reglas_aplicadas jsonb not null,
  aprobado_por text,
  creado_en timestamptz not null,
  created_at timestamptz not null default now()
);

create index movimientos_fecha_idx on public.movimientos (fecha desc);
create index movimientos_propuesta_id_idx on public.movimientos (propuesta_id);
create index reglas_activas_idx on public.reglas (activa) where activa;
create index decisiones_propuesta_id_idx on public.decisiones (propuesta_id);
create index recibos_propuesta_id_idx on public.recibos (propuesta_id);
create index recibos_estado_idx on public.recibos (estado);

-- El navegador usa anon key y no recibe políticas permisivas. Route Handlers con
-- service role son la única vía de escritura hasta que exista auth de demo.
alter table public.movimientos enable row level security;
alter table public.reglas enable row level security;
alter table public.propuestas enable row level security;
alter table public.decisiones enable row level security;
alter table public.recibos enable row level security;
