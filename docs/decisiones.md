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
