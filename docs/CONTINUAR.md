# Prompt para continuar en una sesión nueva

> **Desactualizado (30/11/2026):** los pasos 1 a 4 de abajo ya se hicieron en otra sesión y el agente está en vivo en el 304. El estado real está en `docs/decisiones.md` (sección "Lanzamiento del agente en el 304"). Queda solo el paso 5 (enero).

Usa la skill agente-ventas-inizitech. Continuamos el agente de WhatsApp de Inizitech. Trabaja en el repo GitHub mauxysalcedo/inizitech-agente-whatsapp (privado): lee primero README.md, docs/decisiones.md, docs/configuracion.md y supabase/functions/whatsapp-agente/index.ts.

ESTADO (30/11/2026):
- Agente ya desplegado como Supabase Edge Function `whatsapp-agente` (proyecto "inizitech Project", wzodisidcsvbsbdyzkty), verify_jwt=false, valida firma HMAC de Kapso (X-Webhook-Signature).
- Tablas listas con RLS cerrada: bot_pausas, bot_memoria (10 msgs, TTL 24 h), bot_textos (12 textos editables). Funciones protegidas con el secreto de Vault 'bot_pausas_secreto'.
- Kapso: proyecto "agente inizitech" (cuenta mauxysalcedo@gmail.com). Número 304 (+57 304 5621589) conectado con COEXISTENCIA, Phone Number ID 1313146718540366, WABA 2254067425359176, tarifas con créditos de Kapso, sin tarjeta en Meta.
- Webhook de Kapso YA creado → https://wzodisidcsvbsbdyzkty.supabase.co/functions/v1/whatsapp-agente con eventos whatsapp.message.received y whatsapp.message.sent.
- Avisos van por el bot de Telegram existente (solo enviar). Chats en telegram_contactos: Mauxy y Mayi.

FALTA (en orden):
1. Si tienes el conector de Kapso: verifica el webhook y su formato real de payload/firma contra el código, y ayúdame a crear la API key de Kapso (yo la copio, tú no la veas).
2. Secretos de la Edge Function (yo los pego en el formulario de Supabase, tú nunca los ves): KAPSO_API_KEY, KAPSO_WEBHOOK_SECRET, GEMINI_API_KEY, BOT_SECRETO (= valor de Vault 'bot_pausas_secreto'), TELEGRAM_AVISOS_CHAT_IDS (preguntarme si a los dos chats o solo al mío), NUMEROS_PRUEBA=573206299941 (para probar primero solo desde mi 320), GEMINI_MODELOS=gemini-3.8-flash más un modelo de respaldo gratis que confirmes que existe. TELEGRAM_BOT_TOKEN ya existe.
3. Prueba real desde mi 320: saludo, precio, domicilio, "Quiero confirmar mi pedido INZ-...", foto (comprobante), audio, garantía, descuento (escala), y que se calle cuando respondo desde el celular. Revisa logs de la función y corrige lo que falle.
4. Cuando todo pase, quitar NUMEROS_PRUEBA para que atienda a todos.
5. Después (enero): Kapso + n8n en Hostinger.

REGLAS: no toques clientes, pedidos, telegram-webhook ni las otras Edge Functions (alerta-pedido, shopify-pedidos, cumpleanos-diario, recordatorio-pendientes). Claves solo en secretos, nunca en código ni GitHub. A Gemini nunca le llegan datos personales. $0: si algo cuesta, para y avísame. Explícame en español casual, un paso a la vez, mensajes cortos.
