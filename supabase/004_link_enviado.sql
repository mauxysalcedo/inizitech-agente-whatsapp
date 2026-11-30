-- 004: ¿ya se le mandó el link de pedidos a este cliente en las últimas 24 h?
-- La memoria que lee Gemini son solo los últimos 10 mensajes; esta función revisa
-- las 24 h completas para que el link no se repita en conversaciones largas.
-- Protegida con el mismo secreto de Vault ('bot_pausas_secreto') que las demás.

create or replace function public.link_enviado(p_telefono text, p_secreto text)
returns boolean
language plpgsql
stable security definer
set search_path to ''
as $$
begin
  if not public._bot_secreto_valido(p_secreto) then
    raise exception 'no autorizado' using errcode = '42501';
  end if;
  return exists (
    select 1 from public.bot_memoria b
     where b.telefono = p_telefono
       and b.rol = 'agente'
       and b.creado_en > now() - interval '24 hours'
       and b.texto like '%inizitech.netlify.app%'
  );
end;
$$;

revoke all on function public.link_enviado(text, text) from public;
grant execute on function public.link_enviado(text, text) to anon, service_role;
