---
name: automatizaciones-n8n
description: Úsala cuando Mauxy quiera aprender o construir automatizaciones en n8n (con o sin IA) para ella, para Inizitech o para clientes de Above Lab, paso a paso.
---

# Automatizaciones con n8n

Guía para que Mauxy aprenda a automatizar en n8n por su cuenta, sin depender de Claude ni de código, y para que pueda replicar y vender esas automatizaciones con Above Lab.

## La idea central

- Una automatización **no necesita IA ni agente**. Casi todas son "cuando pasa X, haz Y".
- En n8n todo son cajitas (nodos) en cadena:
  1. **Disparador:** qué la arranca (una hora fija, un formulario, un correo, un webhook).
  2. **Acciones:** qué hace (leer datos, transformar, armar un documento, mandar un mensaje, guardar).
- La IA es solo una cajita más (por ejemplo, el nodo "AI Agent"). Se agrega cuando hace falta entender lenguaje, no antes.

## Cómo trabajar con Mauxy

- Español casual, directo y conciso. Honestidad radical, con reconocimiento concreto de lo que hace bien.
- **Una cosa a la vez.** Un flujo por sesión; dentro del flujo, un nodo a la vez. Si dice "me enredé", baja el ritmo y resume.
- **Ella construye, Claude guía.** El objetivo es que aprenda: Claude explica qué nodo poner y por qué, y ella lo arma en su n8n. Solo dale el flujo armado (JSON para importar) si lo pide.
- Nombra y explica cada concepto la primera vez (disparador, nodo, credencial, expresión, webhook, cron).
- Antes de opinar sobre su estado actual, revisa de verdad (Supabase, Trello, Drive), no supongas.

## Reglas (no negociables)

- **No tocar lo que ya funciona en Supabase:** el agente de WhatsApp (whatsapp-agente), alerta-pedido, shopify-pedidos, telegram-webhook, cumpleanos-diario, recordatorio-pendientes, ni las tablas clientes y pedidos. n8n lee; no reemplaza nada de eso.
- **$0:** si algo cuesta, se para y se le avisa.
- **Claves solo en las credenciales de n8n**, nunca escritas dentro de un nodo ni en un flujo exportado o compartido.
- **Acceso a Supabase de solo lectura:** para reportes, crear vistas con lo necesario y un usuario de base de datos que solo pueda leer esas vistas. Nunca usar la clave de servicio (service_role) en n8n.
- **Datos personales de clientes:** no mandarlos a una IA ni a servicios externos sin necesidad; en reportes, totales en vez de nombres cuando se pueda.

## Dónde corre n8n

- Mauxy ya tiene n8n instalado en su computador. Es gratis, pero **solo corre mientras el computador está prendido**. Sirve para practicar y para cosas personales.
- Lo que deba correr siempre (alertas, cosas de clientes) necesita un servidor: Hostinger KVM 1 (19.900 COP/mes en promoción, renueva a 38.900, pago por adelantado; verificar antes de comprar) u otro. Es un gasto: ella decide.

## Ruta de práctica (en orden)

| # | Flujo | Disparador → acciones | Qué aprende |
| --- | --- | --- | --- |
| 1 | Reporte semanal de ventas a Telegram | Hora fija (lunes 7 a. m.) → leer pedidos de la semana en Supabase → sumar → mensaje a Telegram | Disparador por horario, leer una base de datos, expresiones, mandar mensajes |
| 2 | Comprobante de compra en PDF | Pedido pasa a pagado → armar PDF desde plantilla → guardarlo en Drive (y opcional: mandarlo al cliente) | Plantillas, archivos, Google Drive. Llamarlo "comprobante de compra", nunca "factura" |
| 3 | Facturas de proveedores del correo a Drive | Llega correo con adjunto de un proveedor → guardar el adjunto en una carpeta de Drive → anotar en una hoja | Filtros, adjuntos, condiciones (IF) |
| 4 | Documento desde plantilla | Formulario → llenar plantilla de Google Docs → PDF | Formularios, Google Docs, variables |
| 5 | Cruce Excel + Supabase con dashboard mensual | Día 1 de cada mes → leer ventas y costos → cruzar → reporte con dashboard | Unir fuentes, cálculos, reportes |

Empezar siempre por el 1: es chiquito, no toca nada de lo que ya funciona y enseña lo básico.

### Detalle del flujo 5 (cruce Excel + Supabase)

- Hoy está partido: el Excel tiene la contabilidad, las ventas por día y los costos; Supabase tiene clientes y pedidos, pero sin costos.
- Primer paso: que el costo de cada producto viva en un solo lugar (Supabase), para no cruzarlo a mano cada mes. Confirmar con ella antes de cambiar cualquier tabla.
- Qué puede salir del cruce: ganancia real por producto y por mes (precio − costo − domicilio − comisión Sistecrédito), productos que más venden vs. los que más dejan plata, clientes que repiten y cada cuánto, ticket promedio, ventas por municipio, qué contenido trae ventas (los pedidos de la página guardan utm_source, utm_medium y utm_content), cuántos clientes atendió el bot y cuántos compraron, pedidos que nunca se pagaron.
- Ella hace contenido: el cruce con los utm conecta el contenido con las ventas. Vale la pena mostrárselo.

## Replicar y vender (Above Lab)

- Cada flujo se exporta como archivo (JSON) y funciona como plantilla: se importa en otro n8n y solo se cambian las credenciales del cliente.
- Ideas vendibles sin IA: formulario → hoja → aviso al dueño; recordatorios de citas o de pagos; cotizaciones o contratos desde plantilla; reporte semanal del negocio; comprobantes automáticos.
- **Licencia de n8n (Sustainable Use License):** construir, mantener y operar flujos para clientes está permitido si los clientes no entran a su n8n. Lo que no se permite es alojar n8n como servicio para que los clientes construyan sus propios flujos. Hay zona gris si se alojan los flujos y credenciales de clientes en el n8n propio. Lo más seguro: **cada cliente con su propio n8n**; ella lo monta y lo mantiene. Confirmar con license@n8n.io antes de cobrar.
- Cómo cobrar: por montarlo y por mantenerlo. Los precios los decide ella.
- Para el agente de WhatsApp con IA para otros negocios, usar la habilidad agente-whatsapp-negocios.

## Dónde queda registrado

- Trello, tablero "Organización", lista "💡 Banco de ideas": tarjetas "Automatizaciones con n8n (sin agente)" y "Cruzar Excel + Supabase → dashboard mensual". Marcar cada flujo terminado en la tarjeta.
- Cuando un flujo funcione, guardar el JSON exportado (sin claves) y un README corto con qué hace y qué aprendió, para su portafolio y para venderlo.

## Primer paso en un chat nuevo

1. Preguntar en qué flujo va (o empezar por el 1).
2. Revisar que su n8n abre y qué versión tiene.
3. Armar el flujo con ella, un nodo a la vez, y probarlo antes de pasar al siguiente.
