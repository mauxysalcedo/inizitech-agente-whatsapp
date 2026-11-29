-- =====================================================================
-- 002: memoria de conversación y textos editables del agente.
-- Aprobado por Mauxy el 29/11/2026 (memoria: últimos 10 mensajes,
-- se borra sola a las 24 horas, tabla cerrada).
--
-- Seguridad (igual que bot_pausas):
--   * Tablas con RLS activada y SIN políticas: la clave pública no las
--     puede leer ni escribir directamente.
--   * La función del agente solo usa "ventanillas" que piden el secreto
--     guardado en Vault ('bot_pausas_secreto').
-- =====================================================================

-- ---------- bot_pausas: nuevo motivo 'escalado' ----------
alter table public.bot_pausas drop constraint if exists bot_pausas_motivo_check;
alter table public.bot_pausas add constraint bot_pausas_motivo_check
  check (motivo in ('mauxy_escribio', 'telegram', 'manual', 'escalado'));

-- ---------- bot_memoria ----------
create table if not exists public.bot_memoria (
  id         bigint generated always as identity primary key,
  telefono   text not null check (telefono ~ '^[0-9]{8,15}$'),
  rol        text not null check (rol in ('cliente', 'agente')),
  texto      text not null check (length(texto) <= 4000),
  wamid      text unique,
  creado_en  timestamptz not null default now()
);
create index if not exists bot_memoria_tel_fecha on public.bot_memoria (telefono, creado_en desc);
comment on table public.bot_memoria is
  'Últimos mensajes de cada chat para que el agente recuerde la conversación. Se borran solos a las 24 horas.';

alter table public.bot_memoria enable row level security;
revoke all on public.bot_memoria from anon, authenticated;

-- Guarda un mensaje. Devuelve false si ese mensaje (wamid) ya estaba:
-- así el agente no responde dos veces cuando Kapso reintenta un aviso.
create or replace function public.guardar_mensaje(
  p_telefono text, p_rol text, p_texto text, p_wamid text, p_secreto text
)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare v_id bigint;
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  delete from public.bot_memoria where creado_en < now() - interval '24 hours';
  insert into public.bot_memoria (telefono, rol, texto, wamid)
  values (p_telefono, p_rol, left(p_texto, 4000), nullif(p_wamid, ''))
  on conflict (wamid) do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;

-- Devuelve los últimos 10 mensajes (de las últimas 24 horas), del más viejo al más nuevo.
create or replace function public.leer_memoria(p_telefono text, p_secreto text)
returns table (rol text, texto text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return query
    select m.rol, m.texto from (
      select b.rol, b.texto, b.creado_en, b.id from public.bot_memoria b
       where b.telefono = p_telefono and b.creado_en > now() - interval '24 hours'
       order by b.creado_en desc, b.id desc limit 10
    ) m order by m.creado_en, m.id;
end;
$$;

-- ---------- bot_textos ----------
create table if not exists public.bot_textos (
  clave           text primary key,
  valor           text not null,
  descripcion     text,
  actualizado_en  timestamptz not null default now()
);
comment on table public.bot_textos is
  'Textos del agente de WhatsApp. Se editan desde el Table Editor; el agente los lee en cada mensaje.';

alter table public.bot_textos enable row level security;
revoke all on public.bot_textos from anon, authenticated;

create or replace function public.leer_textos(p_secreto text)
returns table (clave text, valor text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return query select t.clave, t.valor from public.bot_textos t;
end;
$$;

revoke all on function public.guardar_mensaje(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.leer_memoria(text, text) from public, anon, authenticated;
revoke all on function public.leer_textos(text) from public, anon, authenticated;
grant execute on function public.guardar_mensaje(text, text, text, text, text) to anon;
grant execute on function public.leer_memoria(text, text) to anon;
grant execute on function public.leer_textos(text) to anon;
