// =====================================================================
// instagram-agente: el mismo agente de ventas de Inizitech, para los mensajes
// directos (DM) de Instagram. Función aparte para no arriesgar WhatsApp.
//
// Cómo funciona:
//   Cliente escribe por DM → Meta manda un aviso (webhook) a esta función
//   → reglas fijas (pagos → WhatsApp, audios) o Gemini (estilo corto de Instagram)
//   → responde por la API de Instagram → avisa a Mauxy por Telegram si hace falta.
//
// Usa las mismas tablas y textos que el agente de WhatsApp (bot_textos, bot_memoria,
// bot_pausas, bot_bitacora, productos_publicos, zonas_domicilio). En las tablas, el
// cliente de Instagram se guarda como 'ig' + su ID de Instagram (IGSID).
//
// Secretos (Supabase → Edge Functions → Secrets). Ninguno va en este archivo:
//   IG_ACCESS_TOKEN      token de la cuenta de Instagram de Inizitech (Instagram Login)
//   IG_APP_SECRET        "Instagram app secret" de la app de Meta (firma de los avisos)
//   IG_VERIFY_TOKEN      palabra secreta que se pone también en Meta al configurar el webhook
//   (ya existen) GEMINI_API_KEY, GEMINI_MODELOS, BOT_SECRETO, TELEGRAM_BOT_TOKEN,
//                TELEGRAM_AVISOS_CHAT_IDS, TELEGRAM_CONTROL_TOKEN (opcional)
// Opcional:
//   IG_PRUEBA_USUARIOS   usuarios de Instagram separados por coma: si tiene algo, SOLO
//                        les responde a esos (modo prueba)
// =====================================================================

const SUPA_URL = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const env = (k: string) => Deno.env.get(k) ?? '';

const IG_API = 'https://graph.instagram.com/v23.0';
const MINUTOS_PAUSA = 30;
const TIMEOUT_GEMINI_MS = 25000;
const ESPERA_MENSAJES_MS = 5000;
const WHATSAPP_POR_DEFECTO = 'https://wa.me/573045621589';

// ---------------------------------------------------------------------
// Utilidades (iguales a las del agente de WhatsApp)
// ---------------------------------------------------------------------
const soloDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');
const pesos = (n: number) => '$ ' + Number(n).toLocaleString('es-CO');
const normalizar = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

function horaColombia() {
  const ahora = new Date();
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Bogota', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false,
  }).formatToParts(ahora);
  const get = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  const dia = get('weekday');
  const minutos = (Number(get('hour')) % 24) * 60 + Number(get('minute'));
  const finDeSemana = dia === 'Sat' || dia === 'Sun';
  const abre = finDeSemana ? 10 * 60 : 8 * 60;
  const cierra = finDeSemana ? 21 * 60 : 22 * 60;
  const texto = ahora.toLocaleString('es-CO', {
    timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit',
  });
  return { enHorario: minutos >= abre && minutos < cierra, texto };
}

const VIA = String.raw`(?:calle|cll?|carrera|cra|kra?|cr|diagonal|dg|transversal|tv|avenida|av|autopista|circular|manzana|mza?|lote|casa|apto|apartamento|torre|bloque)`;
const DIRECCION = [
  new RegExp(String.raw`\b${VIA}\b\.?\s*(?:n[°ºo]\.?\s*)?\d+[^,.;\n?!]*`, 'gi'),
  /#\s*\d+\s*[a-z]?\s*[-–]\s*\d+/gi,
  /\bbarrio\s+(?:[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+\s?){1,3}/gi,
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

// Meta firma cada aviso con el "Instagram app secret": X-Hub-Signature-256: sha256=<hex>
async function verificarFirma(cuerpo: string, firma: string | null) {
  const secreto = env('IG_APP_SECRET');
  if (!secreto || !firma) return false;
  const clave = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(cuerpo)));
  const esperado = Array.from(mac).map((b) => b.toString(16).padStart(2, '0')).join('');
  return igualSeguro(esperado, firma.trim().toLowerCase().replace(/^sha256=/, ''));
}

// ---------------------------------------------------------------------
// Supabase (solo clave pública + funciones protegidas con BOT_SECRETO)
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

const INTERRUPTOR_GENERAL = '00000000'; // el mismo /apagar del agente de WhatsApp apaga también Instagram
const pausar = (id: string, minutos: number, motivo: string) =>
  rpc('pausar_chat', { p_telefono: id, p_minutos: minutos, p_motivo: motivo });
const chatPausado = (id: string) => rpc<boolean>('chat_pausado', { p_telefono: id });
const estaPausado = async (id: string) => {
  const [chat, general] = await Promise.all([chatPausado(id), chatPausado(INTERRUPTOR_GENERAL)]);
  return chat || general;
};
const guardar = (id: string, rol: 'cliente' | 'agente', texto: string, mid = '') =>
  rpc<boolean>('guardar_mensaje', { p_telefono: id, p_rol: rol, p_texto: texto, p_wamid: mid ? `ig:${mid}` : '' });
type Msg = { rol: string; texto: string };
const leerMemoria = (id: string) => rpc<Msg[]>('leer_memoria', { p_telefono: id });
const registrar = (id: string, evento: string, detalle = '') =>
  rpc('registrar_evento', { p_telefono: id, p_evento: `ig_${evento}`.slice(0, 40), p_detalle: detalle.slice(0, 300) })
    .catch((e) => console.error('bitácora:', String(e)));

async function llegoOtroMensaje(id: string, antes: Msg[]) {
  const ahora = await leerMemoria(id);
  const a = antes[antes.length - 1];
  const b = ahora[ahora.length - 1];
  if (!a || !b) return false;
  return b.rol !== a.rol || b.texto !== a.texto || ahora.length !== antes.length;
}

// ---------------------------------------------------------------------
// Instagram y Telegram
// ---------------------------------------------------------------------
async function enviarInstagram(igsid: string, texto: string, usuario = '') {
  const r = await fetch(`${IG_API}/me/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('IG_ACCESS_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipient: { id: igsid }, message: { text: texto.slice(0, 1000) } }),
  });
  if (!r.ok) {
    const err = (await r.text()).slice(0, 200);
    console.error('Instagram envío falló', r.status, err);
    await registrar(igsid, 'envio_fallo', `Instagram ${r.status}: ${err}`);
    await avisarMauxy(`⚠️ El agente NO pudo responder un DM de Instagram (error ${r.status}). Respóndele tú.${usuario ? `\nCliente: @${usuario}` : ''}\nhttps://www.instagram.com/direct/inbox/`);
    return false;
  }
  return true;
}

// Usuario y nombre del cliente (para los avisos y el modo prueba). Si falla, sigue sin ellos.
async function perfil(igsid: string): Promise<{ usuario: string; nombre: string }> {
  try {
    const r = await fetch(`${IG_API}/${igsid}?fields=username,name`, {
      headers: { Authorization: `Bearer ${env('IG_ACCESS_TOKEN')}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return { usuario: '', nombre: '' };
    const j = await r.json();
    return { usuario: String(j.username ?? ''), nombre: String(j.name ?? '') };
  } catch {
    return { usuario: '', nombre: '' };
  }
}

const chatsAvisos = () =>
  (env('TELEGRAM_AVISOS_CHAT_IDS') || env('TELEGRAM_CHAT_ID')).split(',').map((c) => c.trim()).filter(Boolean);

async function avisarMauxy(texto: string) {
  const token = env('TELEGRAM_BOT_TOKEN');
  const chats = chatsAvisos();
  if (!token || chats.length === 0) { console.error('Sin Telegram configurado para avisos'); return; }
  for (const chat_id of chats) {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id, text: `📸 Instagram\n${texto}` }),
    });
    if (!r.ok) console.error('Telegram falló', r.status, (await r.text()).slice(0, 200));
  }
}

const quien = (p: { usuario: string; nombre: string }) =>
  p.usuario ? `@${p.usuario}${p.nombre ? ` (${p.nombre})` : ''}` : (p.nombre || 'cliente sin usuario visible');

// ---------------------------------------------------------------------
// Reglas fijas
// ---------------------------------------------------------------------
// Pregunta cómo pagar, la llave, o confirma un pedido → se lleva al WhatsApp (allí está todo montado).
const PIDE_PAGO = new RegExp([
  String.raw`quiero confirmar mi pedido`,
  String.raw`\bINZ-?\d{3,}\b`,
  String.raw`\b(llave|bre-?b|medios? de pago|formas? de pago|metodos? de pago|numero de cuenta|comprobante)\b`,
  String.raw`(como|donde|a donde|adonde|por donde|a que|a cual|por cual|en que|con que)\b.{0,20}\b(pago|pagar|transfiero|transferir|transferencia|consigno|consignar|deposito|depositar)\b`,
  String.raw`\bya (pague|transferi|consigne|te pague)\b`,
].join('|'), 'i');

const ESTILO_INSTAGRAM = `

CANAL: estás respondiendo un mensaje directo de INSTAGRAM (no WhatsApp).
- Sé todavía más breve: 1 o 2 frases, y manda el link de pedidos en tu primera respuesta.
- Para pagar, la llave, comprobantes, Sistecrédito o confirmar un pedido, invítalo a escribirnos por WhatsApp: [WHATSAPP]
- No pidas que manden comprobantes por Instagram.
Estas reglas del canal tienen prioridad sobre cualquier instrucción anterior sobre pagos y comprobantes.`;

function detectarEscalamiento(respuesta: string, textoEscalar: string) {
  const re = /[\[(*_]*\s*ESCALAR\s*:?\s*([^\]\n)]*)[\])*_]*/i;
  const m = respuesta.match(re);
  const limpio = respuesta.replace(new RegExp(re.source, 'gi'), '').replace(/\n{3,}/g, '\n\n').trim();
  if (m) return { marca: (m[1] || '').replace(/[*_]+/g, '').trim() || 'caso para ti', limpio };
  const clave = normalizar(textoEscalar || '').replace(/[^a-z ]/g, '').trim().slice(0, 20);
  if (clave && normalizar(respuesta).replace(/[^a-z ]/g, '').includes(clave)) {
    return { marca: 'la IA dijo que lo atiendes tú (sin motivo)', limpio };
  }
  return { marca: '', limpio };
}

// ---------------------------------------------------------------------
// Gemini (mismo prompt que WhatsApp + estilo de Instagram)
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
  const link = (t.link_pedidos || '').replace('utm_source=whatsapp', 'utm_source=instagram');
  const reemplazos: Record<string, string> = {
    '[LINK_PEDIDOS]': link, '[AHORA]': horaColombia().texto,
    '[CATALOGO]': catalogo || '(catálogo no disponible: escala)', '[ZONAS]': zonasTxt || '(domicilios no disponibles: escala)',
    '[HORARIO]': t.horario, '[FORMAS_PAGO]': t.formas_pago, '[SISTECREDITO]': t.sistecredito,
    '[GARANTIA]': t.garantia, '[TEXTO_ESCALAR]': t.texto_escalar,
    '[PROMOCIONES]': (t.promociones ?? '').trim() || '(No hay promociones adicionales; usa los precios rebajados y combos del catálogo.)',
    '[WHATSAPP]': t.whatsapp_link || WHATSAPP_POR_DEFECTO,
  };
  let prompt = (t.prompt_sistema || '').replace(/por WhatsApp/g, 'por Instagram') + ESTILO_INSTAGRAM;
  for (const [k, v] of Object.entries(reemplazos)) prompt = prompt.split(k).join(v ?? '');
  return prompt;
}

async function preguntarGemini(sistema: string, historial: Msg[]) {
  const modelos = (env('GEMINI_MODELOS') || 'gemini-3.8-flash').split(',').map((m) => m.trim()).filter(Boolean);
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
          generationConfig: { temperature: 0.3, maxOutputTokens: 300 },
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
async function escalar(igsid: string, id: string, t: Record<string, string>, p: { usuario: string; nombre: string }, motivo: string, ultimo: string, respuestaIA = '') {
  const { enHorario } = horaColombia();
  const respuesta = enHorario ? (respuestaIA || t.texto_escalar)
    : (respuestaIA.replace(t.texto_escalar, '').trim() || t.texto_escalar_fuera_horario);
  await enviarInstagram(igsid, respuesta, p.usuario);
  await guardar(id, 'agente', respuesta);
  await pausar(id, MINUTOS_PAUSA, 'escalado');
  await avisarMauxy(`🙋 Te necesitan en un DM de Instagram\nMotivo: ${motivo}\nCliente: ${quien(p)}\nÚltimo mensaje: ${ultimo.slice(0, 300)}\nhttps://www.instagram.com/direct/inbox/`);
  await registrar(id, 'escalo', motivo);
}

// Texto que se guarda para un mensaje (los adjuntos no traen texto).
function contenido(m: any): { texto: string; tipo: string } {
  const texto = String(m?.text ?? '').trim();
  const adj = Array.isArray(m?.attachments) ? m.attachments : [];
  const tipoAdj = String(adj[0]?.type ?? '');
  if (texto) return { texto, tipo: 'text' };
  if (!tipoAdj) return { texto: '', tipo: 'vacio' };
  if (['share', 'ig_reel', 'reel', 'story_mention', 'ig_post'].includes(tipoAdj)) {
    return { texto: '[El cliente compartió una publicación o reel de Instagram sin escribir nada]', tipo: 'publicacion' };
  }
  return { texto: `[ig:${tipoAdj}]`, tipo: tipoAdj }; // nunca "[audio]" a secas: esa marca es de WhatsApp
}

async function procesarMensaje(ev: any, cuentaId: string) {
  const m = ev?.message;
  if (!m || m.is_deleted || m.is_unsupported) return;
  const remitente = String(ev?.sender?.id ?? '');
  const destinatario = String(ev?.recipient?.id ?? '');

  // Eco: mensaje que salió de la cuenta de Inizitech (lo mandó el agente o Mauxy desde la app).
  if (m.is_echo || remitente === cuentaId) {
    const cliente = soloDigitos(destinatario);
    if (!cliente) return;
    const id = `ig${cliente}`;
    const historial = await leerMemoria(id).catch(() => [] as Msg[]);
    const texto = String(m.text ?? '').trim();
    const delAgente = historial.slice(-4).some((h) => h.rol === 'agente' && h.texto.trim() === texto);
    if (!delAgente) {
      await pausar(id, MINUTOS_PAUSA, 'mauxy_escribio');
      await registrar(id, 'mauxy_escribio', 'pausa 30 min');
    }
    return;
  }

  const igsid = soloDigitos(remitente);
  if (!igsid) return;
  const id = `ig${igsid}`;
  const { texto, tipo } = contenido(m);
  if (tipo === 'vacio') return;

  const p = await perfil(igsid);
  const prueba = env('IG_PRUEBA_USUARIOS').split(',').map((u) => u.trim().replace(/^@/, '').toLowerCase()).filter(Boolean);
  if (prueba.length > 0 && !prueba.includes(p.usuario.toLowerCase())) return; // modo prueba

  await registrar(id, 'recibido', tipo);
  const nuevo = await guardar(id, 'cliente', texto, String(m.mid ?? ''));
  if (!nuevo) { await registrar(id, 'repetido', 'Meta reenvió el mismo mensaje'); return; }
  if (await estaPausado(id)) { await registrar(id, 'en_pausa', 'no responde: Mauxy atiende o ya se escaló'); return; }

  const t = await textos();
  const whatsapp = t.whatsapp_link || WHATSAPP_POR_DEFECTO;

  // 1) Pagos, llave, comprobantes o pedido → al WhatsApp.
  if (tipo === 'text' && PIDE_PAGO.test(normalizar(texto))) {
    const r = t.ig_pagos || `¡Con gusto! 🙌 Para pagar o confirmar tu pedido escríbenos por WhatsApp y allí te pasamos todo: ${whatsapp}`;
    await enviarInstagram(igsid, r, p.usuario);
    await guardar(id, 'agente', r);
    await registrar(id, 'a_whatsapp', 'pagos o pedido');
    return;
  }
  // 2) Foto o archivo: puede ser un comprobante o un producto que le gustó.
  if (tipo === 'image' || tipo === 'file') {
    const r = t.ig_imagen || `¡Gracias! 🙌 Si es un comprobante de pago, envíalo por nuestro WhatsApp: ${whatsapp}. Si es un producto que te gustó, cuéntanos cuál y te ayudamos.`;
    await enviarInstagram(igsid, r, p.usuario);
    await guardar(id, 'agente', r);
    await registrar(id, 'imagen', tipo);
    return;
  }
  // 3) Audio, video, sticker…
  if (tipo !== 'text' && tipo !== 'publicacion') {
    await enviarInstagram(igsid, t.texto_no_soportado, p.usuario);
    await guardar(id, 'agente', t.texto_no_soportado);
    await registrar(id, 'no_soportado', tipo);
    return;
  }

  // 4) Gemini. Espera por si manda varios mensajes seguidos.
  await new Promise((r) => setTimeout(r, ESPERA_MENSAJES_MS));
  const historial = await leerMemoria(id);
  const ultimo = historial[historial.length - 1];
  if (!ultimo || ultimo.rol !== 'cliente' || ultimo.texto !== texto.slice(0, 4000)) {
    await registrar(id, 'agrupado', 'llegó otro mensaje: se responde todo junto');
    return;
  }
  if (await estaPausado(id)) { await registrar(id, 'en_pausa', 'Mauxy tomó el chat mientras esperaba'); return; }
  const sistema = await armarPrompt(t);
  const respuesta = await preguntarGemini(sistema, historial);
  if (await llegoOtroMensaje(id, historial) || await estaPausado(id)) {
    await registrar(id, 'descartado', 'llegó otro mensaje o Mauxy tomó el chat mientras la IA pensaba');
    return;
  }
  if (!respuesta) {
    await escalar(igsid, id, t, p, 'La IA no respondió (Gemini saturado o caído)', texto);
    return;
  }
  const { marca, limpio } = detectarEscalamiento(respuesta, t.texto_escalar);
  if (marca) {
    await escalar(igsid, id, t, p, marca, texto, limpio);
    return;
  }
  const enviado = await enviarInstagram(igsid, limpio, p.usuario);
  await guardar(id, 'agente', limpio);
  if (enviado) await registrar(id, 'respondio', `IA · ${limpio.length} caracteres`);
}

async function procesar(cuerpo: any) {
  if (cuerpo?.object !== 'instagram') return;
  for (const entrada of cuerpo.entry ?? []) {
    const cuentaId = String(entrada?.id ?? '');
    for (const ev of entrada?.messaging ?? []) {
      try {
        await procesarMensaje(ev, cuentaId);
      } catch (err) {
        console.error('Error procesando DM:', String(err));
        const igsid = soloDigitos(ev?.sender?.id);
        await registrar(igsid ? `ig${igsid}` : '', 'error', String(err).slice(0, 250));
        if (!ev?.message?.is_echo) {
          await avisarMauxy('⚠️ El agente tuvo un error y NO respondió un DM. Revisa los mensajes de Instagram.\nhttps://www.instagram.com/direct/inbox/')
            .catch(() => {});
        }
      }
    }
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // Verificación del webhook: Meta llama una vez con hub.challenge al configurarlo.
  if (req.method === 'GET') {
    const token = url.searchParams.get('hub.verify_token') ?? '';
    if (url.searchParams.get('hub.mode') === 'subscribe' && igualSeguro(token, env('IG_VERIFY_TOKEN'))) {
      return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
    }
    return new Response('ok');
  }
  if (req.method !== 'POST') return new Response('ok');
  const crudo = await req.text();
  if (!(await verificarFirma(crudo, req.headers.get('X-Hub-Signature-256')))) {
    if (req.headers.get('X-Hub-Signature-256')) await registrar('', 'firma_invalida', 'aviso de Instagram con firma que no coincide');
    return new Response('no autorizado', { status: 401 });
  }
  let cuerpo: any;
  try { cuerpo = JSON.parse(crudo); } catch { return new Response('json inválido', { status: 400 }); }
  // Meta espera respuesta rápida: se contesta ya y se trabaja por detrás.
  // @ts-ignore EdgeRuntime existe en Supabase Edge Functions
  EdgeRuntime.waitUntil(procesar(cuerpo));
  return new Response('EVENT_RECEIVED');
});
