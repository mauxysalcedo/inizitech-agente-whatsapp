-- 009 (07/12/2026): las tablas del bot aceptan también clientes de Instagram.
-- WhatsApp: número (8-15 dígitos). Instagram: 'ig' + ID de Instagram del cliente (IGSID).
alter table public.bot_pausas drop constraint if exists bot_pausas_telefono_check;
alter table public.bot_pausas add constraint bot_pausas_telefono_check
  check (telefono ~ '^[0-9]{8,15}$' or telefono ~ '^ig[0-9]{6,25}$');
alter table public.bot_memoria drop constraint if exists bot_memoria_telefono_check;
alter table public.bot_memoria add constraint bot_memoria_telefono_check
  check (telefono ~ '^[0-9]{8,15}$' or telefono ~ '^ig[0-9]{6,25}$');

-- Link de WhatsApp que el agente de Instagram manda para pagos y comprobantes.
insert into public.bot_textos (clave, valor, descripcion) values
($t$whatsapp_link$t$, $t$https://wa.me/573045621589$t$, $t$Link al WhatsApp del negocio. El agente de Instagram lo manda para pagos y comprobantes.$t$)
on conflict (clave) do nothing;
