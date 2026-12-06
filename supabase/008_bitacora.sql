-- 008 (06/12/2026): bitácora del agente para revisar qué pasó con cada mensaje.
-- Guarda SOLO: hora, últimos 4 dígitos del número, qué pasó y un detalle técnico corto.
-- Nunca el texto del mensaje. Se borra sola a los 30 días. Tabla cerrada (RLS sin políticas).
create table if not exists public.bot_bitacora (
  id         bigint generated always as identity primary key,
  creado_en  timestamptz not null default now(),
  tel4       text not null default '' check (tel4 ~ '^[0-9]{0,4}$'),
  evento     text not null check (length(evento) <= 40),
  detalle    text not null default '' check (length(detalle) <= 300)
);
create index if not exists bot_bitacora_fecha on public.bot_bitacora (creado_en desc);
comment on table public.bot_bitacora is
  'Qué hizo el agente con cada mensaje (sin el texto). Últimos 4 dígitos del número. Se borra a los 30 días.';
alter table public.bot_bitacora enable row level security;
revoke all on public.bot_bitacora from anon, authenticated;

create or replace function public.registrar_evento(
  p_telefono text, p_evento text, p_detalle text, p_secreto text
)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  delete from public.bot_bitacora where creado_en < now() - interval '30 days';
  insert into public.bot_bitacora (tel4, evento, detalle)
  values (right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 4),
          left(coalesce(p_evento, ''), 40), left(coalesce(p_detalle, ''), 300));
end;
$$;
revoke all on function public.registrar_evento(text, text, text, text) from public, anon, authenticated;
grant execute on function public.registrar_evento(text, text, text, text) to anon;
