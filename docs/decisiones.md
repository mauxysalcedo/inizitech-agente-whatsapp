# Decisiones tomadas

## 28/11/2026 — Números de WhatsApp

| Número | Uso |
| --- | --- |
| 304 (negocio, público) | Número del agente. Se conecta por **coexistencia** (sigue funcionando en la app de WhatsApp Business del celular). |
| 320 (personal) | Solo para pruebas: hace de "cliente". |
| +1 555 162 1686 (prueba de Meta) | Para construir y probar el agente mientras se aprueba la coexistencia. |

- Camino elegido: opción A del plan (Tech Provider + coexistencia con el 304). Si en una semana no sale, se pasa a la opción B (SIM nueva).
- **No** conectar el 304 directo a la API sin coexistencia: se saldría de la app del celular.
- El número real se conecta solo cuando pasen las pruebas del paso 9 (regla de oro del plan).
- Cambiar de número de prueba al 304 en n8n = cambiar el Phone Number ID en el nodo de configuración.

## 28/11/2026 (actualización) — SIM nueva para arrancar

- Mauxy compra una **SIM prepago nueva** solo para el agente (opción B). Es lo más rápido: no necesita verificación del negocio ni trámite de proveedor.
- La SIM nueva **no** se instala en WhatsApp del celular: se registra directo en la app de Meta "Inizitech Agente".
- En paralelo se intenta la coexistencia con el 304 (verificación del negocio + Tech Provider), sin prisa.
- El 304 y el 320 siguen igual en el celular.

## 29/11/2026 — Dónde va a vivir el agente (PENDIENTE)

- Oracle Cloud: registro rechazado (devolvieron el cobro de verificación).
- Google Cloud: exige un **prepago** para activar la cuenta (Error 403 al abrir Compute Engine). No se pagó.
- Opciones abiertas: (A) pagar el prepago de Google, (B) Supabase Edge Functions ($0, igual que el bot de Telegram), (C) reintentar Oracle.
- Mientras tanto, el agente funciona en n8n en el PC (`n8n` en PowerShell → `localhost:5678`, flujo "Agente inizitech").

## 29/11/2026 — Kapso para conectar el 304

- Google Cloud descartado: el prepago es de $100.000 COP.
- **Kapso** (proveedor oficial de WhatsApp) conecta el **304 con coexistencia**: sigue en la app del celular y el agente responde por la API. Plan gratis: 2.000 mensajes/mes, 1 número (verificar al crear la cuenta).
- Ya no hace falta la SIM nueva (si Meta acepta el 304 para coexistencia).
- Mauxy quita la "regla de oro": se conecta el número real apenas funcione (con una prueba rápida desde el 320 antes).
- n8n en el PC no sirve para producción (necesita estar prendido 24/7 con dirección pública). Opciones para el "cerebro":
  1. **Workflows visuales de Kapso** (cajitas con nodo de agente de IA, viven en Kapso): revisar si están en el plan gratis y qué IA usan.
  2. **Supabase Edge Function** (código, $0 seguro).
- n8n queda en el PC para practicar.

## 29/11/2026 — Decisión final para diciembre: Kapso + Supabase

- El agente vive en una **Supabase Edge Function nueva** (`whatsapp-agente`), al lado del bot de Telegram, sin tocar las funciones existentes.
- WhatsApp entra por **Kapso** (304 con coexistencia).
- La pausa es automática: cuando Mauxy responde desde el celular, Kapso avisa y el agente se calla 30 min (no hace falta tocar `telegram-webhook`).
- n8n queda para más adelante (cuando haya servidor: Oracle con otra tarjeta, servidor pago o n8n Cloud).

## 30/11/2026 — Lanzamiento del agente en el 304

- Secretos de la Edge Function cargados (valores solo en Supabase): KAPSO_API_KEY, KAPSO_WEBHOOK_SECRET, GEMINI_API_KEY, BOT_SECRETO, TELEGRAM_AVISOS_CHAT_IDS, GEMINI_MODELOS, KAPSO_GRAPH_VERSION.
- Avisos por Telegram: a Mauxy y a Mayi.
- Modelos: `gemini-3.8-flash` y de respaldo `gemini-3.5-flash-lite` (los dos gratis en AI Studio). El 30/11 el 3.8 respondía 503 (saturado) casi siempre; atendió el respaldo.
- Kapso API: versión `v24.0` (la que usa su documentación actual).
- **Saludo automático y mensaje de ausencia de WhatsApp Business: APAGADOS.** Salen desde la app del celular, el agente los veía como "Mauxy escribió" y se callaba 30 min con cada cliente nuevo. Además el cliente recibía dos saludos.
- Link de pedidos: solo una vez por conversación (24 h). Se repite solo si el cliente lo pide o dice que va a comprar ("me los llevo", "quiero pedir"…).
- Mensajes seguidos: el agente espera 5 s y responde todo junto; si llega otro mensaje mientras Gemini piensa, descarta la respuesta vieja.
- Prompt: cuando preguntan cómo o a dónde pagar, el agente da siempre la llave completa.
- Pruebas reales desde el 320 y el número de Maira: todas pasaron (precios, domicilio, zona sin cobertura, tiempos, pagos, llave, pedido INZ, comprobante, audio/sticker, originalidad, garantía, descuento, avisos de Telegram, silencio al escribir desde el celular).
- `NUMEROS_PRUEBA` borrado: desde el 30/11/2026 ~9:00 a. m. el agente atiende a todos.
- Para volver a modo prueba: crear el secreto `NUMEROS_PRUEBA=573206299941` en Supabase → Edge Functions → Secrets.
- Orden de modelos: `gemini-3.5-flash-lite,gemini-3.8-flash,gemini-3.1-flash-lite` (el 3.8 estaba saturado; los tres gratis).
- Direcciones tapadas antes de ir a Gemini (calle, carrera, mz, casa, apto, #10-20, barrio, "mi dirección es…"). Los nombres NO se tapan (decisión de Mauxy). El municipio no se tapa. La memoria del bot guarda el original 24 h.
- Pausa al escalar bajada de 2 h a 30 min (decisión de Mauxy, 30/11).
- Audio sin texto: si el cliente manda un audio y en 5 min no escribe nada, el chat pasa a Mauxy (aviso 🎤 por Telegram). Lo revisa pg_cron cada minuto (`revisar-audios-whatsapp`, ver `supabase/005_audios_sin_respuesta.sql`).
- Pendiente (enero): Gemini pago con los créditos de Google AI Pro (10 USD/mes por el Google Developer Program). La suscripción sola no sirve para la API: hace falta reclamar los créditos, vincular un proyecto de Cloud con facturación, crear ahí una clave y pegarla en GEMINI_API_KEY (sin cambios de código). Si Google Cloud pide prepago, parar y decidir. Costo estimado con 3.5 Flash-Lite: menos de 1 USD/mes.
- Bot de control de Telegram (/activar, /pausa, /apagar, /encender, /estado y botones en los avisos): código listo en la función y migración `006_control_telegram.sql`, pero NO activado (Mauxy no lo ve necesario por ahora). Para activarlo: crear bot en BotFather, secreto TELEGRAM_CONTROL_TOKEN y correr la tarea `configurar-telegram`.
- Enero: Kapso + n8n en Hostinger VPS (ver habilidad agente-ventas-inizitech, "Plan de enero 2027").

## 29/11/2026 — Hoja de ruta

1. **Ahora:** terminar Kapso + Supabase (agente `whatsapp-agente` ya desplegado).
2. **Siguiente:** Kapso + n8n en **Hostinger VPS** (plan KVM 1, ~25.000 COP/mes en promoción, pago por adelantado; verificar el total y la renovación antes de comprar).
   Idea de negocio: replicar este modelo para otros negocios y cobrarles sobre eso.

### 30/11, 12:20 — Pedidos que no empiezan con la frase exacta
- Una clienta confirmó un pedido desde la página y el bot no mandó la llave: el mensaje traía "Quiero confirmar mi pedido" pero no al principio, y la regla exigía que empezara así.
- Ahora el bot manda la llave y las formas de pago si el mensaje **contiene** la frase, en cualquier parte. Si solo trae el número (INZ-1023) sin la frase, la manda solo si no se mandó en las últimas 24 h, para no repetirla cuando preguntan "¿dónde va mi pedido?".
- Al desplegar hubo unos 2 minutos de caída (12:17–12:19) por un error al subir el código; Kapso reintentó los mensajes y llegaron.

### 30/11, 12:30 — La llave también cuando preguntan cómo pagar
- Mauxy pidió que el bot mande la llave y las formas de pago (mensaje fijo, no la IA) en los dos casos: cuando llega el pedido de la página y cuando el cliente pregunta por dónde pagar.
- Frases que la activan siempre: "¿cuál es la llave?", "¿por dónde pago?", "¿a qué cuenta transfiero?", "medios de pago", "Bre-B"… (`PIDE_PAGO`).
- "Ya hice el pedido" o un número INZ sin la frase (`YA_PIDIO`): solo si no se mandó en las últimas 24 h.
- No la activan: "ya pagué", "ya te transferí", "¿dónde va mi pedido?", "¿aceptan Sistecrédito?" (esas las responde la IA o escalan).
- Probado con 22 frases antes de desplegar (versión 20, sin caída).

### 05/12 — Promociones y descuentos
- Problema: cuando preguntaban por promos o descuentos, a veces el cliente recibía "Ya te atendemos…" y a Mauxy no le llegaba aviso. Causa: la IA escribía el texto de escalamiento pero olvidaba la etiqueta `[ESCALAR: …]`, y el código solo avisaba con la etiqueta exacta.
- Código (versión 21): `detectarEscalamiento` reconoce la etiqueta con otros formatos (sin corchetes, en negrita) y también el texto de escalamiento sin etiqueta → igual avisa por Telegram y pausa. Si la respuesta queda vacía, manda el texto de escalamiento. Probado con 7 casos.
- Prompt: nueva sección PROMOCIONES Y DESCUENTOS: el agente responde (precios rebajados del catálogo, combos y el texto `promociones`) y manda el link. Solo escala si es una promo que no conoce o un descuento adicional. Al final, recordatorio obligatorio de la etiqueta.
- Nuevo texto editable `promociones` en `bot_textos` (vacío por ahora): Mauxy escribe ahí las promos de Instagram.
- Pendiente de decisión de Mauxy: si el agente puede dar el código INIZI10.
- SQL en `supabase/007_promociones.sql`.
- (05/12) Decisión de Mauxy: combos y productos en promo ya tienen el descuento aplicado → no hay descuento extra sobre ellos. Si lo piden, el agente lo explica (no escala). Descuento en un producto que no está en promo ni es combo → escala.
- (06/12) "Hola, quiero más información" = mensaje automático de un anuncio de Instagram (Click to WhatsApp). El agente saluda, ofrece promos y combos con precios, pregunta cuál le interesa y manda el link. No escala. Mejora posible: leer el `referral` que Kapso manda en el primer mensaje de un anuncio para saber QUÉ anuncio fue (requiere cambio de código).
- (06/12) Versión 22: el agente lee el `referral` de Meta (título y texto del anuncio de Instagram que trajo al cliente) y lo agrega al mensaje como "[Viene del anuncio de Instagram: …]". La IA responde directo sobre ese producto con los precios del catálogo. Si el anuncio promete algo que no está en el catálogo, escala. Los audios siguen guardándose como "[audio]" exacto (lo necesita la tarea de audios).
- (06/12) Precio Combo 2 relojes: $109.000 en Supabase (página y agente). En Shopify las 3 variantes pasaron de $114.400 a $113.360 (= $109.000 + 4 % que se suma en Shopify por la comisión de la pasarela).

### 06/12 — Bitácora del agente (versión 23)
- Caso que la motivó: Vladimir escribió el lunes 30/11 entre 3:02 y 3:23 p. m. (6 mensajes) y no recibió respuesta ni hubo aviso a Telegram. No estaba en pausa y el código era el mismo que funcionó después; los registros de ese día ya se habían borrado (Supabase gratis guarda 24 h), así que no se pudo saber si Kapso no entregó o si falló el envío.
- Nueva tabla `bot_bitacora` (RLS cerrada, se borra a los 30 días): hora, últimos 4 dígitos, evento y detalle técnico. Nunca el texto del mensaje.
- Eventos: recibido, repetido, en_pausa, formas_pago, comprobante, no_soportado, agrupado, descartado, respondio, escalo, envio_fallo, mauxy_escribio, error, firma_invalida, evento_otro.
- Si Kapso falla al enviar una respuesta, ahora también avisa a Mauxy por Telegram ("⚠️ El agente NO pudo responderle…").
- Para revisar: `select (creado_en at time zone 'America/Bogota') hora, tel4, evento, detalle from bot_bitacora order by id desc limit 50;`
- Si un cliente dice que no le respondieron y en la bitácora NO aparece "recibido" para sus 4 dígitos → el mensaje nunca llegó: revisar Kapso (webhook, entregas, número conectado).

### 06/12 — Versión 24: nunca callado sin avisar
- Mauxy confirmó que los mensajes de Vladimir (30/11, 3:02–3:23 p. m.) SÍ llegaron a la bandeja de Kapso, pero el agente no respondió ni avisó. Causa más probable: Meta mandó un ID anónimo del usuario (BSUID, "CO.…") en vez del número; el agente no lo reconocía y fallaba en silencio (o salía sin hacer nada si no había número).
- Ahora: si el remitente no trae un número válido → bitácora `sin_numero` (dice si trae BSUID) + aviso a Telegram con el nombre del contacto. Si cualquier error interrumpe un mensaje → bitácora `error` + aviso a Telegram.
- Pendiente si la bitácora confirma BSUID: responder usando `recipient` (BSUID) en vez de `to`, y ajustar las tablas para aceptar ese ID.

## 07/12/2026 — Agente en Instagram (DM)
- Decisión de Mauxy: el mismo cerebro (precios, promos, textos de Supabase) con estilo de Instagram: 1-2 frases + link de pedido. Pagos, llave, comprobantes y pedidos se llevan al WhatsApp 304 (allí está todo montado).
- Función aparte `instagram-agente` (versión 1) para no arriesgar WhatsApp. Conexión directa con Meta (Instagram API con Instagram Login), sin Kapso. $0.
- Tablas del bot aceptan 'ig' + IGSID (migración 009). Bitácora con eventos `ig_*`. Avisos a Telegram con "📸 Instagram" y el @usuario del cliente.
- Si Mauxy responde desde la app de Instagram (eco), el agente se calla 30 min. Los ecos de las respuestas del propio agente se ignoran.
- El /apagar general (fila 00000000) también apaga Instagram.
- Probado con 12 situaciones simuladas.
- Falta (Mauxy): permitir acceso a mensajes en Instagram; agregar Instagram a la app de Meta "Inizitech Agente"; secretos IG_ACCESS_TOKEN, IG_APP_SECRET, IG_VERIFY_TOKEN; webhook a https://wzodisidcsvbsbdyzkty.supabase.co/functions/v1/instagram-agente (campo `messages`); app en vivo (política de privacidad).
- Ojo: el token de Instagram dura 60 días; hay que renovarlo (pendiente automatizar).
