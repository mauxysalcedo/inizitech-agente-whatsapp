# Agente de WhatsApp de Inizitech

Agente de IA que responde los mensajes de WhatsApp de Inizitech: precios, domicilios, pagos, garantía y el link del pedido rápido. Lo que necesita a una persona (comprobantes, garantías, Sistecrédito, quejas) lo avisa por Telegram.

**Stack (todo $0):** Supabase Edge Function (cerebro) · Kapso (WhatsApp, número 304 con coexistencia) · Gemini (Google AI Studio) · Supabase (precios, domicilios, pausas) · bot de Telegram existente para avisos. n8n queda para más adelante (ver `docs/decisiones.md`).

## Carpetas

| Carpeta | Qué hay |
| --- | --- |
| `PLAN-BOT.md` | Plan aprobado: reglas, textos fijos, pasos y pruebas |
| `servidor/` | Instalación de n8n en Oracle (Docker + HTTPS + copias de seguridad) |
| `n8n/` | Flujos de n8n en JSON para importar |
| `supabase/` | Cambios de la base de datos (por ejemplo, `bot_pausas`) |
| `docs/` | Decisiones, configuración (datos no secretos) y manual simple: cómo cambiar textos y precios, pausar el bot y qué hacer si falla |

## Reglas de seguridad

- Ninguna clave ni token va en este repo. Viven en variables de entorno del servidor o en las credenciales de n8n.
- En Supabase el agente solo lee `productos_publicos` y `zonas_domicilio` con la clave pública, y solo escribe en `bot_pausas`.
- A Gemini nunca le llegan datos personales: pedidos y comprobantes van por reglas fijas.

## Estado

**30/11/2026: agente EN VIVO en el 304** (Supabase Edge Function `whatsapp-agente` + Kapso + Gemini). Detalle en `docs/decisiones.md`. Lo de abajo es el historial del plan original con n8n.

- [x] Paso 3: clave de Gemini (guardada por Mauxy, fuera del repo)
- [x] Paso 2: Oracle rechazó el registro (devolvió el cobro). Se reemplazó por Supabase Edge Functions
- [x] Paso 4-PC (temporal): n8n 2.49.8 instalado en el PC de Mauxy (Node 24.22.3, `npm install -g n8n`). Se prende con `n8n` en PowerShell y se usa en `localhost:5678`. Para construir y probar mientras llega Oracle
- [ ] Paso 4: servidor con n8n en Oracle (subdominio `inizitech-bot.duckdns.org` ya reservado)
- [x] Paso 5: app de Meta "Inizitech Agente" y número de prueba (+1 555 162 1686). Mensaje de prueba recibido el 28/11. Falta conectar el webhook a n8n
- [x] Paso 6: Supabase. `productos_publicos` y `zonas_domicilio` se leen con la clave pública (probado 28/11). `bot_pausas` creada con RLS cerrada + funciones `pausar_chat` / `chat_pausado` protegidas con secreto en Vault (`bot_pausas_secreto`). Probado
- [~] Paso 7 (parte 1): `n8n/agente-pruebas.json` funcionando en el chat de prueba de n8n el 29/11 (todo en verde, respuesta en ~24 s con Gemini 3.8 Flash). Pendiente: conectar WhatsApp, reglas fijas (pausa, comprobantes, audios), aviso a Telegram, modelo de respaldo y tiempo máximo
- [ ] Paso 7 (parte 2): flujo principal de n8n
- [ ] Paso 8: `/pausa` y `/activar` en Telegram
- [ ] Paso 9: pruebas con amigos
- [ ] Paso 10: número real
- [ ] Paso 12: manual final

## Habilidades de Claude

- En `habilidades/` de este repo: `agente-ventas-inizitech` (este agente, con su estado y plan) y `agente-whatsapp-negocios` (el método para montarlo en otro negocio).
- Las demás (`automatizaciones-n8n` y otras): en [`mauxysalcedo/claude-skills`](https://github.com/mauxysalcedo/claude-skills).
