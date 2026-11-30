---
name: "agente-whatsapp-negocios"
description: "Úsala cuando Mauxy quiera montarle a un negocio (propio o de un cliente de Above Lab) un agente de IA que atienda por WhatsApp con Kapso, Supabase, Gemini y avisos por Telegram."
---

# Agente de WhatsApp para negocios (método Inizitech)

Método probado con Inizitech (en vivo desde el 30/11/2026) para que un negocio responda por WhatsApp al instante, sin perder la atención humana: el agente resuelve lo repetitivo y le pasa a la persona lo que necesita criterio. El código de referencia está en el repo privado `mauxysalcedo/inizitech-agente-whatsapp` (Edge Function `supabase/functions/whatsapp-agente/index.ts` y migraciones `supabase/00X_*.sql`): úsalo como plantilla, cambiando textos, catálogo y números.

## Cómo trabajar con Mauxy

- Español casual, directo, un paso a la vez, mensajes cortos. Explica cada concepto nuevo (webhook, secreto, firma, RLS, cron) la primera vez.
- Ella decide lo de negocio (tono, políticas, precios, a quién avisar). Pregunta una decisión por mensaje.
- Claves: siempre las pega la persona en el formulario de secretos de Supabase. Tú nunca las ves. Verifica comparando la huella SHA256 que muestra Supabase (con `printf %s valor | sha256sum` para valores no secretos, o pidiéndole a la base solo la huella para secretos de Vault). Si por accidente ves un secreto, díselo y ofrece cambiarlo.
- Si algo cuesta dinero, para y pregunta.

## Arquitectura ($0)

Cliente → WhatsApp (número del negocio con **coexistencia**: sigue en la app del celular) → **Kapso** (plan gratis: 2.000 mensajes/mes entrantes+salientes, 1 número) → webhook firmado → **Supabase Edge Function** (verify_jwt=false; valida HMAC SHA256 hex del cuerpo crudo en `X-Webhook-Signature`) → reglas fijas o **Gemini** (AI Studio) → respuesta por la API de Kapso (`https://api.kapso.ai/meta/whatsapp/v24.0/{phone_number_id}/messages`, cabecera `X-API-Key`) → avisos a la persona por **Telegram**.

Meta da 1.000 mensajes de servicio gratis al mes por número. Verifica precios y límites actuales antes de proponer (cambian).

## Pasos

1. **Diseño con el dueño:** catálogo y precios (en Supabase), zonas de domicilio, formas de pago (mensaje fijo, nunca generado por IA), garantía, horario, tiempos de entrega, cuándo pasa el chat a la persona, a quién avisar.
2. **Kapso:** cuenta, conectar el número con coexistencia, webhook a la función con eventos `whatsapp.message.received` y `whatsapp.message.sent`, API key (Integrations → API keys). El botón "Copy" falla en el navegador de la app de Claude: usar Show + selección manual, o el Chrome normal.
3. **Supabase:** tablas del bot con RLS cerrada y funciones `security definer` protegidas con un secreto de Vault (pausas, memoria 10 msgs/24 h, textos editables, link enviado, audios pendientes). El catálogo se lee con la clave pública por una vista pública.
4. **Secretos de la función:** KAPSO_API_KEY, KAPSO_WEBHOOK_SECRET, GEMINI_API_KEY, BOT_SECRETO (= secreto de Vault), TELEGRAM_BOT_TOKEN, TELEGRAM_AVISOS_CHAT_IDS, GEMINI_MODELOS (en orden, con respaldo), KAPSO_GRAPH_VERSION, NUMEROS_PRUEBA (solo durante pruebas).
5. **Probar con el evento de prueba de Kapso** ("Message sent") y revisar en los logs que dé 200 (401 = secreto mal pegado; compara huellas).
6. **Pruebas reales en modo prueba** (guion abajo), corregir, y solo entonces borrar NUMEROS_PRUEBA.
7. **Manual simple** para el dueño y nota en `docs/decisiones.md`.

## Lo que aprendimos (no repetir errores)

- **Apagar el saludo automático y el mensaje de ausencia de WhatsApp Business**: salen desde la app con `origin = business_app` y el agente cree que la persona escribió y se calla con cada cliente nuevo.
- **Mensajes seguidos:** esperar ~5 s, responder solo el último aviso con todo junto, y descartar la respuesta si llegó otro mensaje mientras la IA pensaba (si no, respuestas dobles).
- **Link de pedidos una sola vez por conversación** (revisar 24 h en la base, no solo la memoria de 10 mensajes); repetirlo si lo piden o dicen que van a comprar.
- **Datos a la IA:** tapar teléfonos, correos, números largos y direcciones antes de enviar a Gemini (el municipio no). En el plan gratis de Gemini, Google puede usar y revisar los mensajes: avisarle al dueño desde el principio. Plan pago = proyecto de Cloud con facturación (Google AI Pro trae 10 USD/mes de créditos).
- **Gemini 3.8 Flash estuvo saturado (503) todo el día**: poner primero el modelo que responde (3.5 Flash-Lite) y dos de respaldo; si todos fallan, escalar a la persona.
- **Audios:** pedir que escriba; si en 5 min no escribe, pasar el chat (pg_cron cada minuto llama a la función solo si hay pendientes, con el secreto desde Vault en una cabecera).
- **Pausas:** 30 min si la persona escribe desde el celular y 30 min al escalar (Inizitech empezó con 2 h y resultó demasiado). En pruebas, cada escalado pausa el número de prueba: quitar la pausa antes de la siguiente prueba.
- **Nunca** confirmar pagos, inventar precios o fechas, ni hacerse pasar por la persona.

## Guion de pruebas

Saludo · precio · combos · domicilio a zona con cobertura y sin cobertura (no debe inventar) · tiempo de entrega · formas de pago y llave (preguntada de varias formas) · "Quiero confirmar mi pedido" · foto de comprobante (aviso) · audio y sticker · audio sin escribir 5 min (aviso) · originalidad · garantía · descuento · pedir hablar con una persona · dos mensajes seguidos (una sola respuesta) · "me los llevo" (manda link) · dirección en el chat (responde normal) · escribir desde el celular del negocio (el agente se calla) · confirmar que los avisos de Telegram llegan.

## Para replicarlo en otro negocio (Above Lab)

Copiar el repo como plantilla, cambiar textos (`bot_textos`), catálogo, zonas, número y Phone Number ID, y destinatarios de avisos. Cada negocio con su propio proyecto de Supabase, cuenta de Kapso y claves. Explicarle al cliente costos, límites gratis y la privacidad de Gemini antes de lanzar.