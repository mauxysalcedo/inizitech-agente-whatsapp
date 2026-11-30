-- 006: control del agente desde Telegram (bot "Inizitech Control").
--   * activar_chat: reactiva el agente con un cliente. No borra la fila: deja
--     actualizado_en = now() para que un audio viejo no vuelva a disparar aviso.
--   * listar_pausas: para el comando /estado.
--   * Interruptor general: la fila con telefono '00000000' pausa el agente con TODOS
--     (/apagar y /encender). _audios_pendientes no avisa mientras esté apagado.
-- Todas protegidas con el secreto del Vault 'bot_pausas_secreto'.

create or replace function public.activar_chat(p_telefono text, p_secreto text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  update public.bot_pausas
     set pausado_hasta = now(), motivo = 'telegram', actualizado_en = now()
   where telefono = p_telefono;
end;
$$;

revoke all on function public.activar_chat(text, text) from public;
grant execute on function public.activar_chat(text, text) to anon, service_role;

create or replace function public.listar_pausas(p_secreto text)
returns table (telefono text, pausado_hasta timestamptz, motivo text)
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return query
    select b.telefono, b.pausado_hasta, b.motivo
      from public.bot_pausas b
     where b.pausado_hasta > now()
     order by b.pausado_hasta;
end;
$$;

revoke all on function public.listar_pausas(text) from public;
grant execute on function public.listar_pausas(text) to anon, service_role;

-- Audios pendientes: igual que en 005, pero sin avisar si el agente está apagado.
create or replace function public._audios_pendientes(p_minutos int)
returns table (telefono text, creado_en timestamptz)
language sql
stable security definer
set search_path to ''
as $$
  select m.telefono, max(m.creado_en)
    from public.bot_memoria m
   where m.rol = 'cliente'
     and m.texto = '[audio]'
     and m.creado_en < now() - make_interval(mins => p_minutos)
     and m.creado_en > now() - interval '2 hours'
     and not exists (
       select 1 from public.bot_pausas g
        where g.telefono = '00000000' and g.pausado_hasta > now())
     and not exists (
       select 1 from public.bot_memoria x
        where x.telefono = m.telefono and x.rol = 'cliente' and x.creado_en > m.creado_en)
     and not exists (
       select 1 from public.bot_pausas p
        where p.telefono = m.telefono
          and (p.pausado_hasta > now() or p.actualizado_en >= m.creado_en))
   group by m.telefono;
$$;

revoke all on function public._audios_pendientes(int) from public, anon, authenticated;
