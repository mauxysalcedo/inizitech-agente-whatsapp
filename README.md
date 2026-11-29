# Agente de WhatsApp de Inizitech

Agente de IA que responde los mensajes de WhatsApp de Inizitech: precios, domicilios, pagos, garantía y el link del pedido rápido. Lo que necesita a una persona (comprobantes, garantías, Sistecrédito, quejas) lo avisa por Telegram.

**Stack (todo $0):** n8n en Oracle Cloud Always Free · Gemini (Google AI Studio) · Supabase (proyecto "inizitech Project") · WhatsApp Cloud API · bot de Telegram existente para avisos.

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

- [x] Paso 3: clave de Gemini (guardada por Mauxy, fuera del repo)
- [ ] Paso 2: cuenta de Oracle (registro hecho el 28/11, esperando correo de cuenta lista)
- [ ] Paso 4: servidor con n8n en Oracle (subdominio `inizitech-bot.duckdns.org` ya reservado)
- [x] Paso 5: app de Meta "Inizitech Agente" y número de prueba (+1 555 162 1686). Mensaje de prueba recibido el 28/11. Falta conectar el webhook a n8n
- [x] Paso 6: Supabase. `productos_publicos` y `zonas_domicilio` se leen con la clave pública (probado 28/11). `bot_pausas` creada con RLS cerrada + funciones `pausar_chat` / `chat_pausado` protegidas con secreto en Vault (`bot_pausas_secreto`). Probado
- [ ] Paso 7: flujo principal de n8n
- [ ] Paso 8: `/pausa` y `/activar` en Telegram
- [ ] Paso 9: pruebas con amigos
- [ ] Paso 10: número real
- [ ] Paso 12: manual final
