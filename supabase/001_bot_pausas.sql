-- =====================================================================
-- bot_pausas: chats donde el agente NO debe responder (porque Mauxy
-- está atendiendo). Paso 6 del plan.
--
-- Seguridad:
--   * La tabla tiene RLS activada y SIN políticas: con la clave pública
--     (anon) nadie la puede leer ni escribir directamente.
--   * n8n solo usa dos funciones ("ventanillas"):
--       pausar_chat(telefono, minutos, secreto)
--       chat_pausado(telefono, secreto) -> true / false
--   * Cada función revisa un secreto guardado en Supabase Vault con el
--     nombre 'bot_pausas_secreto'. El secreto NO está en este archivo:
--     se crea aparte, generado al azar dentro de la base de datos.
--   * Las filas vencidas hace más de 7 días se borran solas
--     (no guardamos teléfonos más tiempo del necesario).
-- =====================================================================

create table if not exists public.bot_pausas (
  telefono        text primary key
                  check (telefono ~ '^[0-9]{8,15}$'),
  pausado_hasta   timestamptz not null,
  motivo          text not null default 'manual'
                  check (motivo in ('mauxy_escribio', 'telegram', 'manual')),
  actualizado_en  timestamptz not null default now()
);

comment on table public.bot_pausas is
  'Chats de WhatsApp donde el agente no responde. Solo se usa a través de las funciones pausar_chat y chat_pausado.';
comment on column public.bot_pausas.telefono is
  'Número del cliente tal como lo manda WhatsApp, solo dígitos (ej. 573001234567).';

alter table public.bot_pausas enable row level security;
revoke all on public.bot_pausas from anon, authenticated;

-- ---------------------------------------------------------------------
-- Revisión del secreto (interna, no se expone)
-- ---------------------------------------------------------------------
create or replace function public._bot_secreto_valido(p_secreto text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select ds.decrypted_secret = p_secreto
       from vault.decrypted_secrets ds
      where ds.name = 'bot_pausas_secreto'
      limit 1),
    false);
$$;

revoke all on function public._bot_secreto_valido(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- pausar_chat: pausa (minutos > 0) o reactiva (minutos = 0) un chat.
-- Si ya había una pausa más larga, no la acorta.
-- Devuelve hasta cuándo queda pausado (null si se reactivó).
-- ---------------------------------------------------------------------
create or replace function public.pausar_chat(
  p_telefono text,
  p_minutos  integer,
  p_secreto  text,
  p_motivo   text default 'mauxy_escribio'
)
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hasta timestamptz;
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  if p_minutos is null or p_minutos < 0 or p_minutos > 43200 then
    raise exception 'minutos debe estar entre 0 y 43200 (30 días)';
  end if;

  -- limpieza: borra pausas vencidas hace más de 7 días
  delete from public.bot_pausas where pausado_hasta < now() - interval '7 days';

  if p_minutos = 0 then
    delete from public.bot_pausas where telefono = p_telefono;
    return null;
  end if;

  insert into public.bot_pausas as b (telefono, pausado_hasta, motivo, actualizado_en)
  values (p_telefono, now() + make_interval(mins => p_minutos), p_motivo, now())
  on conflict (telefono) do update
    set pausado_hasta  = greatest(b.pausado_hasta, excluded.pausado_hasta),
        motivo         = excluded.motivo,
        actualizado_en = now()
  returning pausado_hasta into v_hasta;

  return v_hasta;
end;
$$;

-- ---------------------------------------------------------------------
-- chat_pausado: responde solo true / false. Nunca devuelve teléfonos.
-- ---------------------------------------------------------------------
create or replace function public.chat_pausado(
  p_telefono text,
  p_secreto  text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return exists (
    select 1 from public.bot_pausas
     where telefono = p_telefono and pausado_hasta > now()
  );
end;
$$;

-- Solo la clave pública (anon) puede llamar las dos ventanillas.
revoke all on function public.pausar_chat(text, integer, text, text) from public, anon, authenticated;
revoke all on function public.chat_pausado(text, text) from public, anon, authenticated;
grant execute on function public.pausar_chat(text, integer, text, text) to anon;
grant execute on function public.chat_pausado(text, text) to anon;

-- ---------------------------------------------------------------------
-- El secreto se crea UNA sola vez, aparte, generado al azar:
--
--   select vault.create_secret(
--     encode(extensions.gen_random_bytes(32), 'hex'),
--     'bot_pausas_secreto',
--     'Clave que n8n usa para llamar pausar_chat y chat_pausado');
--
-- Para verlo (y copiarlo a las credenciales de n8n):
-- Supabase > Project Settings > Vault > bot_pausas_secreto
-- ---------------------------------------------------------------------
