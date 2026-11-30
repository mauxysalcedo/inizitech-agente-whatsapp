// =====================================================================
// whatsapp-agente: agente de ventas de Inizitech para WhatsApp (vía Kapso).
//
// Cómo funciona:
//   Cliente escribe al 304 → Kapso manda un aviso (webhook) a esta función
//   → reglas fijas (pausa, pedido, comprobante, audio) o Gemini
//   → responde por la API de Kapso → avisa a Mauxy por Telegram si hace falta.
//
// Ninguna clave va en este archivo. Secretos de la función (Supabase →
// Edge Functions → Secrets):
//   KAPSO_API_KEY            clave de la API de Kapso
//   KAPSO_WEBHOOK_SECRET     secreto del webhook de Kapso (firma de los avisos)
//   GEMINI_API_KEY           clave de Google AI Studio
//   BOT_SECRETO              mismo valor que el secreto de Vault 'bot_pausas_secreto'
//   TELEGRAM_BOT_TOKEN       (ya existe, lo usa el bot de Telegram) solo para ENVIAR avisos
//   TELEGRAM_AVISOS_CHAT_IDS chat_id(s) de Telegram que reciben avisos, separados por coma
// Opcionales:
//   GEMINI_MODELOS           modelos en orden de preferencia (por defecto gemini-3.8-flash)
//   NUMEROS_PRUEBA           si tiene números (ej. 573206299941), SOLO responde a esos
//   KAPSO_GRAPH_VERSION      por defecto v23.0
//
// Reglas de datos: el agente solo LEE productos_publicos y zonas_domicilio con la
// clave pública; usa bot_pausas, bot_memoria y bot_textos a través de funciones
// protegidas con BOT_SECRETO. A Gemini nunca le llegan pedidos ni comprobantes,
// y los números de teléfono / correos del texto se tapan antes de enviarlo.
// =====================================================================

const SUPA_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const env = (k: string) => Deno.env.get(k) ?? '';

const MINUTOS_PAUSA_MAUXY = 30;      // si Mauxy escribe desde el celular
const MINUTOS_PAUSA_ESCALADO = 120;  // después de pasarle el chat a Mauxy
const MINUTOS_AUDIO_SIN_TEXTO = 5;   // si manda audio y no escribe en este tiempo, pasa a Mauxy
// Phone Number ID del 304 en Kapso (no es secreto). Se usa en las tareas programadas.
const PHONE_ID_304 = '1313146718540366';
const TIMEOUT_GEMINI_MS = 25000;
const ESPERA_MENSAJES_MS = 5000;     // espera por si el cliente manda varios mensajes seguidos

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const soloDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');
const pesos = (n: number) => '$ ' + Number(n).toLocaleString('es-CO');
const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

function horaColombia() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false,
  }).formatToParts(ahora);
  const get = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  const dia = get('weekday'); // Mon..Sun
  const minutos = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
  const finDeSemana = dia === 'Sat' || dia === 'Sun';
  const abre = finDeSemana ? 10 * 60 : 8 * 60;
  const cierra = finDeSemana ? 21 * 60 : 22 * 60;
  const texto = ahora.toLocaleString('es-CO', {
    timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  });
  return { enHorario: minutos >= abre && minutos < cierra, texto };
}

// Tapa teléfonos, correos, números largos (cédulas, cuentas) y direcciones antes de mandar
// texto a Gemini. Solo afecta lo que sale hacia Google: la memoria del bot guarda el original.
// El municipio NO se tapa (el agente lo necesita para cotizar el domicilio).
const VIA = String.raw`(?:calle|cll?|carrera|cra|kra?|cr|diagonal|dg|transversal|tv|avenida|av|autopista|circular|manzana|mza?|lote|casa|apto|apartamento|torre|bloque)`;
const DIRECCION = [
  // "calle 5 #10-20", "Cra. 3 No 4-15", "mz 2 casa 5", "apto 301"…  (vía + número hasta la coma o el punto)
  new RegExp(String.raw`\b${VIA}\b\.?\s*(?:n[°ºo]\.?\s*)?\d+[^,.;\n?!]*`, 'gi'),
  // "#10-20" suelto
  /#\s*\d+\s*[a-z]?\s*[-–]\s*\d+/gi,
  // "barrio Las Flores" (hasta 3 palabras)
  /\bbarrio\s+(?:[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+\s?){1,3}/gi,
  // "mi dirección es …" / "dirección: …"
  /\b(?:mi\s+)?direcci[oó]n\s*(?:es|:)\s*[^,.;\n?!]+/gi,
];
function taparDatosPersonales(s: string) {
  let r = s.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[correo]');
  for (const re of DIRECCION) r = r.replace(re, '[dirección] ');
  return r
    .replace(/(\+?\d[\d\s().-]{6,}\d)/g, '[número]')
    .replace(/(\[dirección\]\s*)+/g, '[dirección] ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function igualSeguro(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

async function verificarFirma(cuerpo: string, firma: string | null) {
  const secreto = env('KAPSO_WEBHOOK_SECRET');
  if (!secreto || !firma) return false;
  const clave = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(cuerpo)));
  const esperado = Array.from(mac).map((b) => b.toString(16).padStart(2, '0')).join('');
  const recibido = firma.trim().toLowerCase().replace(/^sha256=/, '');
  if (esperado.length !== recibido.length) return false;
  let dif = 0;
  for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recibido.charCodeAt(i);
  return dif === 0;
}

// ---------------------------------------------------------------------
// Supabase (solo clave pública)
// ---------------------------------------------------------------------
async function rpc<T>(nombre: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SUPA_URL}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...args, p_secreto: env('BOT_SECRETO') }),
  });
  if (!r.ok) throw new Error(`rpc ${nombre}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function leer<T>(ruta: string): Promise<T> {
  const r = await fetch(`${SUPA_URL}/rest/v1/${ruta}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
  if (!r.ok) throw new Error(`leer ${ruta}: ${r.status}`);
  return r.json();
}

async function textos(): Promise<Record<string, string>> {
  const filas = await rpc<{ clave: string; valor: string }[]>('leer_textos', {});
  return Object.fromEntries(filas.map((f) => [f.clave, f.valor]));
}

const pausar = (telefono: string, minutos: number, motivo: string) =>
  rpc('pausar_chat', { p_telefono: telefono, p_minutos: minutos, p_motivo: motivo });
const estaPausado = (telefono: string) => rpc<boolean>('chat_pausado', { p_telefono: telefono });
const guardar = (telefono: string, rol: 'cliente' | 'agente', texto: string, wamid = '') =>
  rpc<boolean>('guardar_mensaje', { p_telefono: telefono, p_rol: rol, p_texto: texto, p_wamid: wamid });

type Msg = { rol: string; texto: string };

// ¿Cambió la memoria desde que se leyó? (llegó otro mensaje del cliente o alguien ya respondió)
async function llegoOtroMensaje(telefono: string, antes: Msg[]) {
  const ahora = await rpc<Msg[]>('leer_memoria', { p_telefono: telefono });
  const a = antes[antes.length - 1];
  const b = ahora[ahora.length - 1];
  if (!a || !b) return false;
  return b.rol !== a.rol || b.texto !== a.texto || contarPendientes(ahora) !== contarPendientes(antes);
}

function contarPendientes(h: { rol: string }[]) {
  let n = 0;
  for (let i = h.length - 1; i >= 0 && h[i].rol === 'cliente'; i--) n++;
  return n;
}

// ---------------------------------------------------------------------
// Kapso y Telegram
// ---------------------------------------------------------------------
async function enviarWhatsApp(phoneNumberId: string, a: string, texto: string) {
  const version = env('KAPSO_GRAPH_VERSION') || 'v23.0';
  const r = await fetch(`https://api.kapso.ai/meta/whatsapp/${version}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { 'X-API-Key': env('KAPSO_API_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: a, type: 'text', text: { body: texto } }),
  });
  if (!r.ok) console.error('Kapso envío falló', r.status, await r.text());
}

async function avisarMauxy(texto: string) {
  const token = env('TELEGRAM_BOT_TOKEN');
  const chats = (env('TELEGRAM_AVISOS_CHAT_IDS') || env('TELEGRAM_CHAT_ID')).split(',').map((c) => c.trim()).filter(Boolean);
  if (!token || chats.length === 0) { console.error('Sin Telegram configurado para avisos'); return; }
  for (const chat_id of chats) {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id, text: texto }),
    });
    if (!r.ok) console.error('Telegram falló', r.status);
  }
}

const linkChat = (tel: string) => `https://wa.me/${tel}`;

// ---------------------------------------------------------------------
// Link de pedidos: solo una vez por conversación
// ---------------------------------------------------------------------
const DOMINIO_PEDIDOS = 'inizitech.netlify.app';
// El cliente pide el link de nuevo o dice que ya va a comprar (texto normalizado: minúsculas, sin tildes).
const PIDE_LINK = new RegExp([
  String.raw`\b(link|enlace|pagina|web|catalogo)\b`,
  String.raw`donde (pido|compro|hago)`,
  String.raw`como (pido|compro|hago (el )?pedido)`,
  String.raw`(hacer|montar) (el |mi )?pedido`,
  String.raw`quiero (comprar|pedir|ordenar|llevar)`,
  String.raw`voy a (comprar|pedir|ordenar|llevar)`,
  String.raw`\b(lo|la|los|las) (quiero|compro|pido|llevo)\b`,
  String.raw`me (lo|la|los|las) (llevo|compro)`,
].join('|'));
const AVISO_LINK_YA_ENVIADO =
  '\n\nIMPORTANTE: en esta conversación YA le enviaste el link de pedidos. NO lo vuelvas a enviar ni lo menciones; solo responde la pregunta.';

const contieneLink = (s: string, link: string) => (!!link && s.includes(link)) || s.includes(DOMINIO_PEDIDOS);

// Quita las líneas que traen el link. Si la respuesta quedaría vacía, solo quita la URL.
function quitarLink(s: string, link: string) {
  const sinLineas = s.split('\n').filter((l) => !contieneLink(l, link)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  if (sinLineas) return sinLineas;
  return s.split(link || DOMINIO_PEDIDOS).join('').replace(/https?:\/\/\S*inizitech\.netlify\.app\S*/g, '').trim();
}

// ---------------------------------------------------------------------
// Gemini
// ---------------------------------------------------------------------
async function armarPrompt(t: Record<string, string>) {
  const [productos, zonas] = await Promise.all([
    leer<any[]>('productos_publicos?select=nombre,categoria,precio,precio_antes,opciones,es_combo,descripcion&order=orden'),
    leer<any[]>('zonas_domicilio?select=municipio,costo,activo'),
  ]);
  const catalogo = productos.map((p) => {
    const op = (p.opciones || []).map((o: any) => o.etiqueta).join(', ');
    let l = `- ${p.nombre} (${p.categoria}${p.es_combo ? ', combo' : ''}): ${pesos(p.precio)}`;
    if (p.precio_antes) l += ` (antes ${pesos(p.precio_antes)})`;
    if (op) l += `. El cliente elige: ${op}`;
    if (p.descripcion) l += `. ${p.descripcion}`;
    return l;
  }).join('\n');
  const zonasTxt = zonas.filter((z) => z.activo !== false).map((z) => `- ${z.municipio}: ${pesos(z.costo)}`).join('\n');
  const reemplazos: Record<string, string> = {
    '[LINK_PEDIDOS]': t.link_pedidos, '[AHORA]': horaColombia().texto,
    '[CATALOGO]': catalogo || '(catálogo no disponible: escala)', '[ZONAS]': zonasTxt || '(domicilios no disponibles: escala)',
    '[HORARIO]': t.horario, '[FORMAS_PAGO]': t.formas_pago, '[SISTECREDITO]': t.sistecredito,
    '[GARANTIA]': t.garantia, '[TEXTO_ESCALAR]': t.texto_escalar,
  };
  let prompt = t.prompt_sistema;
  for (const [k, v] of Object.entries(reemplazos)) prompt = prompt.split(k).join(v ?? '');
  return prompt;
}

async function preguntarGemini(sistema: string, historial: { rol: string; texto: string }[]) {
  const modelos = (env('GEMINI_MODELOS') || 'gemini-3.8-flash').split(',').map((m) => m.trim()).filter(Boolean);
  // Gemini espera turnos alternados que empiecen por el cliente: se juntan los seguidos.
  const contents: { role: string; parts: { text: string }[] }[] = [];
  for (const m of historial) {
    const role = m.rol === 'agente' ? 'model' : 'user';
    const text = m.rol === 'cliente' ? taparDatosPersonales(m.texto) : m.texto;
    const ultimo = contents[contents.length - 1];
    if (ultimo && ultimo.role === role) ultimo.parts[0].text += '\n' + text;
    else if (contents.length > 0 || role === 'user') contents.push({ role, parts: [{ text }] });
  }
  if (contents.length === 0) return null;
  for (const modelo of modelos) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': env('GEMINI_API_KEY'), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 400 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_GEMINI_MS),
      });
      if (!r.ok) { console.error(`Gemini ${modelo}:`, r.status, (await r.text()).slice(0, 300)); continue; }
      const data = await r.json();
      const texto = (data?.candidates?.[0]?.content?.parts ?? []).map((p: any) => p.text ?? '').join('').trim();
      if (texto) return texto;
    } catch (e) {
      console.error(`Gemini ${modelo} no respondió:`, String(e));
    }
  }
  return null;
}

// ---------------------------------------------------------------------
// Lógica principal
// ---------------------------------------------------------------------
async function escalar(phoneId: string, tel: string, t: Record<string, string>, motivo: string, ultimo: string) {
  const { enHorario } = horaColombia();
  const respuesta = enHorario ? t.texto_escalar : t.texto_escalar_fuera_horario;
  await enviarWhatsApp(phoneId, tel, respuesta);
  await guardar(tel, 'agente', respuesta);
  await pausar(tel, MINUTOS_PAUSA_ESCALADO, 'escalado');
  await avisarMauxy(`🙋 Te necesitan en WhatsApp\nMotivo: ${motivo}\nCliente: +${tel}\nÚltimo mensaje: ${ultimo.slice(0, 300)}\n${linkChat(tel)}`);
}

async function procesarRecibido(evento: any) {
  const msg = evento?.message ?? {};
  const phoneId = String(evento?.phone_number_id ?? evento?.conversation?.phone_number_id ?? '');
  const tel = soloDigitos(msg.from || evento?.conversation?.phone_number);
  if (!phoneId || !tel) return;

  const prueba = env('NUMEROS_PRUEBA').split(',').map(soloDigitos).filter(Boolean);
  if (prueba.length > 0 && !prueba.includes(tel)) return; // modo prueba: solo números autorizados

  const tipo = String(msg.type ?? '');
  if (tipo === 'reaction') return;
  const texto = String(msg.text?.body ?? msg.kapso?.content ?? '').trim();

  // Guardar primero: si el aviso llega repetido (mismo wamid), no se responde dos veces.
  const resumen = tipo === 'text' ? texto : `[${tipo}]`;
  const guardado = /quiero confirmar mi pedido/i.test(texto) ? '[Cliente confirmó un pedido]' : (resumen || '[mensaje]');
  const nuevo = await guardar(tel, 'cliente', guardado, String(msg.id ?? ''));
  if (!nuevo) return;

  if (await estaPausado(tel)) return; // Mauxy está atendiendo

  const t = await textos();
  const { enHorario } = horaColombia();

  // 1) Pedido desde la página
  if (tipo === 'text' && normalizar(texto).startsWith('quiero confirmar mi pedido')) {
    await enviarWhatsApp(phoneId, tel, t.mensaje_formas_pago);
    await guardar(tel, 'agente', '[Se enviaron las formas de pago]');
    const numero = texto.toUpperCase().match(/INZ-\d+/)?.[0] ?? '(sin número)';
    if (normalizar(texto).includes('sistecr')) {
      await avisarMauxy(`🧾 Pedido ${numero} con Sistecrédito\nCliente: +${tel}\n${linkChat(tel)}`);
    }
    return;
  }

  // 2) Comprobante (foto o PDF)
  if (tipo === 'image' || tipo === 'document') {
    const respuesta = enHorario ? t.comprobante_en_horario : t.comprobante_fuera_horario;
    await enviarWhatsApp(phoneId, tel, respuesta);
    await guardar(tel, 'agente', respuesta);
    await pausar(tel, MINUTOS_PAUSA_ESCALADO, 'escalado');
    await avisarMauxy(`💰 Posible comprobante de pago (${tipo === 'image' ? 'foto' : 'archivo'})\nCliente: +${tel}\nRevísalo en WhatsApp antes de confirmar.\n${linkChat(tel)}`);
    return;
  }

  // 3) Audio, video, sticker, ubicación…
  if (tipo !== 'text') {
    await enviarWhatsApp(phoneId, tel, t.texto_no_soportado);
    await guardar(tel, 'agente', t.texto_no_soportado);
    return;
  }

  // 4) Todo lo demás: Gemini.
  // Espera unos segundos: si el cliente manda varios mensajes seguidos, solo responde
  // el último aviso, con todos los mensajes juntos (evita respuestas dobles).
  await new Promise((r) => setTimeout(r, ESPERA_MENSAJES_MS));
  const historial = await rpc<{ rol: string; texto: string }[]>('leer_memoria', { p_telefono: tel });
  const ultimoMsg = historial[historial.length - 1];
  // (guardar_mensaje corta a 4000 caracteres; por eso el caso de textos muy largos)
  const esElMismo = !!ultimoMsg && (ultimoMsg.texto === guardado ||
    (ultimoMsg.texto.length >= 3900 && guardado.startsWith(ultimoMsg.texto)));
  if (!ultimoMsg || ultimoMsg.rol !== 'cliente' || !esElMismo) return; // llegó otro más nuevo o ya se respondió
  if (await estaPausado(tel)) return;
  // El link de pedidos va solo una vez por conversación (revisa las 24 h completas, no solo 10 mensajes).
  const yaMandoLink = historial.some((m) => m.rol === 'agente' && contieneLink(m.texto, t.link_pedidos)) ||
    await rpc<boolean>('link_enviado', { p_telefono: tel }).catch(() => false);
  // Mensajes del cliente que aún no tienen respuesta (pueden ser varios seguidos).
  const pendientes: string[] = [];
  for (let i = historial.length - 1; i >= 0 && historial[i].rol === 'cliente'; i--) pendientes.unshift(historial[i].texto);
  const pideLink = PIDE_LINK.test(normalizar(pendientes.join(' ')));
  let sistema = await armarPrompt(t);
  if (yaMandoLink && !pideLink) sistema += AVISO_LINK_YA_ENVIADO;
  const respuesta = await preguntarGemini(sistema, historial);
  // Si mientras Gemini pensaba llegó otro mensaje del cliente, esta respuesta ya quedó vieja:
  // la descarta y responde el aviso más nuevo, con todo junto (evita respuestas dobles).
  // Y si Mauxy tomó el chat mientras tanto, tampoco responde.
  if (await llegoOtroMensaje(tel, historial) || await estaPausado(tel)) return;
  if (!respuesta) {
    await escalar(phoneId, tel, t, 'La IA no respondió (Gemini saturado o caído)', texto);
    return;
  }
  const marca = respuesta.match(/\[ESCALAR:\s*([^\]]*)\]/i);
  let limpio = respuesta.replace(/\[ESCALAR:[^\]]*\]/gi, '').trim();
  if (yaMandoLink && !pideLink) limpio = quitarLink(limpio, t.link_pedidos) || limpio;
  if (marca) {
    const { enHorario: h } = horaColombia();
    const final = h ? limpio : (limpio.replace(t.texto_escalar, '').trim() || t.texto_escalar_fuera_horario);
    await enviarWhatsApp(phoneId, tel, final);
    await guardar(tel, 'agente', final);
    await pausar(tel, MINUTOS_PAUSA_ESCALADO, 'escalado');
    await avisarMauxy(`🙋 Te necesitan en WhatsApp\nMotivo: ${marca[1].trim() || 'caso para ti'}\nCliente: +${tel}\nÚltimo mensaje: ${texto.slice(0, 300)}\n${linkChat(tel)}`);
    return;
  }
  await enviarWhatsApp(phoneId, tel, limpio);
  await guardar(tel, 'agente', limpio);
}

async function procesarEnviado(evento: any) {
  // Coexistencia: si el mensaje salió desde la app del celular (Mauxy), el agente se calla.
  const msg = evento?.message ?? {};
  if (msg?.kapso?.origin !== 'business_app') return;
  const tel = soloDigitos(evento?.conversation?.phone_number || msg.to);
  if (tel) await pausar(tel, MINUTOS_PAUSA_MAUXY, 'mauxy_escribio');
}

// Tarea programada (pg_cron, cada minuto): audios sin texto después de unos minutos → pasan a Mauxy.
async function revisarAudios() {
  const pendientes = await rpc<{ telefono: string }[]>('audios_pendientes', { p_minutos: MINUTOS_AUDIO_SIN_TEXTO });
  if (pendientes.length === 0) return;
  const t = await textos();
  for (const { telefono } of pendientes) {
    try {
      if (await estaPausado(telefono)) continue;
      await escalar(env('KAPSO_PHONE_NUMBER_ID') || PHONE_ID_304, telefono, t,
        `🎤 Mandó un audio y no escribió en ${MINUTOS_AUDIO_SIN_TEXTO} min`, '[audio]');
    } catch (e) {
      console.error('Error con audio pendiente:', String(e));
    }
  }
}

async function procesar(nombreEvento: string, cuerpo: any) {
  const eventos = cuerpo?.batch === true && Array.isArray(cuerpo.data) ? cuerpo.data : [cuerpo];
  for (const e of eventos) {
    try {
      if (nombreEvento === 'whatsapp.message.received') await procesarRecibido(e);
      else if (nombreEvento === 'whatsapp.message.sent') await procesarEnviado(e);
    } catch (err) {
      console.error('Error procesando evento:', String(err));
    }
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok');
  // Tareas programadas desde la base (pg_cron), protegidas con el secreto del bot.
  const tarea = req.headers.get('X-Bot-Tarea');
  if (tarea) {
    if (!igualSeguro(req.headers.get('X-Bot-Secreto') ?? '', env('BOT_SECRETO'))) {
      return new Response('no autorizado', { status: 401 });
    }
    // @ts-ignore EdgeRuntime existe en Supabase Edge Functions
    if (tarea === 'revisar-audios') EdgeRuntime.waitUntil(revisarAudios().catch((e) => console.error('revisarAudios:', String(e))));
    return new Response('ok');
  }
  const crudo = await req.text();
  if (!(await verificarFirma(crudo, req.headers.get('X-Webhook-Signature')))) {
    return new Response('no autorizado', { status: 401 });
  }
  let cuerpo: any;
  try { cuerpo = JSON.parse(crudo); } catch { return new Response('json inválido', { status: 400 }); }
  const evento = req.headers.get('X-Webhook-Event') ?? '';
  // Responder rápido a Kapso y trabajar por detrás.
  // @ts-ignore EdgeRuntime existe en Supabase Edge Functions
  EdgeRuntime.waitUntil(procesar(evento, cuerpo));
  return new Response('ok');
});
