-- 005: audios que se quedaron sin respuesta.
-- Si un cliente manda un audio, el agente le pide que escriba. Si a los 5 minutos
-- no ha escrito nada, el chat se le pasa a Mauxy (aviso por Telegram).
--
-- Cómo funciona:
--   pg_cron corre public.revisar_audios_pendientes() cada minuto. Esa función solo
--   llama a la Edge Function whatsapp-agente si de verdad hay audios pendientes
--   (así no se gastan invocaciones). La llamada va con el secreto del Vault
--   'bot_pausas_secreto' en un encabezado: ninguna clave queda escrita aquí.

-- Audios del cliente sin nada escrito después, sin pausa activa y sin que nadie
-- haya tomado el chat desde que llegó el audio.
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
       select 1 from public.bot_memoria x
        where x.telefono = m.telefono and x.rol = 'cliente' and x.creado_en > m.creado_en)
     and not exists (
       select 1 from public.bot_pausas p
        where p.telefono = m.telefono
          and (p.pausado_hasta > now() or p.actualizado_en >= m.creado_en))
   group by m.telefono;
$$;

revoke all on function public._audios_pendientes(int) from public, anon, authenticated;

-- La Edge Function la consulta con el secreto.
create or replace function public.audios_pendientes(p_minutos int, p_secreto text)
returns table (telefono text)
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return query select a.telefono from public._audios_pendientes(p_minutos) a;
end;
$$;

revoke all on function public.audios_pendientes(int, text) from public;
grant execute on function public.audios_pendientes(int, text) to anon, service_role;

-- La corre pg_cron: si hay pendientes, despierta a la Edge Function.
create or replace function public.revisar_audios_pendientes()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if exists (select 1 from public._audios_pendientes(5)) then
    perform net.http_post(
      url := 'https://wzodisidcsvbsbdyzkty.supabase.co/functions/v1/whatsapp-agente',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Bot-Tarea', 'revisar-audios',
        'X-Bot-Secreto', (select ds.decrypted_secret from vault.decrypted_secrets ds
                           where ds.name = 'bot_pausas_secreto' limit 1)),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000);
  end if;
end;
$$;

revoke all on function public.revisar_audios_pendientes() from public, anon, authenticated;

select cron.schedule('revisar-audios-whatsapp', '* * * * *', 'select public.revisar_audios_pendientes()');
