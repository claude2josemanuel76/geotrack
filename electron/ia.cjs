/* ============================================================
   HINCA Suite · Interpretación asistida del estudio geotécnico
   ------------------------------------------------------------
   Cuando la lectura automática no reconoce la tabla, se puede
   pedir ayuda a un modelo de lenguaje.

   Esto NO es como el resto de la aplicación: el texto del estudio
   SALE DEL EQUIPO y viaja al servidor de Anthropic. Por eso:

     · está apagado mientras no se configure una clave propia,
     · la clave se guarda en la carpeta de datos del usuario y
       nunca dentro del proyecto,
     · antes de cada envío se avisa de qué se manda y adónde,
     · lo que devuelve el modelo pasa por la misma tabla de
       revisión que la lectura automática: sigue sin entrar nada
       en el proyecto sin que una persona lo apruebe.

   Un estudio geotécnico lleva datos del cliente. Que se envíe o
   no es una decisión suya, no de la aplicación.
   ============================================================ */
const fs = require('node:fs');
const path = require('node:path');
const { app, dialog, shell } = require('electron');

const MODELO = 'claude-sonnet-5-5';
const MAX_CARACTERES = 60000;
const PALABRAS = ['estrat', 'litolog', 'suelo', 'capa', 'espesor', 'potencia',
                  'cohesi', 'rozamiento', 'spt', 'densidad', 'arcilla', 'arena',
                  'grava', 'limo', 'relleno', 'sondeo'];

const rutaConfig = () => path.join(app.getPath('userData'), 'ia.json');

function leerConfig() {
  try { return JSON.parse(fs.readFileSync(rutaConfig(), 'utf8')); }
  catch { return {}; }
}

function guardarConfig(c) {
  const dir = path.dirname(rutaConfig());
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(rutaConfig(), JSON.stringify(c, null, 2), { mode: 0o600 });
}

/** Estado para la interfaz: si hay clave, sin devolverla. */
function estado() {
  const c = leerConfig();
  const k = String(c.clave || '');
  return {
    configurada: k.length > 10,
    pista: k ? k.slice(0, 7) + '…' + k.slice(-4) : '',
    modelo: c.modelo || MODELO,
    ruta: rutaConfig(),
  };
}

function configurar({ clave, modelo }) {
  const c = leerConfig();
  if (clave !== undefined) c.clave = String(clave || '').trim();
  if (modelo) c.modelo = String(modelo).trim();
  if (!c.clave) { try { fs.unlinkSync(rutaConfig()); } catch { /* no había */ } }
  else guardarConfig(c);
  return estado();
}

/**
 * Recorta el documento a lo que parece hablar de suelos, para no mandar
 * cincuenta páginas de un informe cuando interesan dos.
 */
function recortar(filas) {
  const lineas = (filas || []).map(f => f.join('\t'));
  const interesa = i => {
    const v = (lineas[i] || '').toLowerCase();
    return PALABRAS.some(p => v.includes(p));
  };
  const marcadas = new Set();
  lineas.forEach((_, i) => {
    if (!interesa(i)) return;
    for (let k = Math.max(0, i - 4); k <= Math.min(lineas.length - 1, i + 14); k++) marcadas.add(k);
  });
  const elegidas = marcadas.size ? [...marcadas].sort((a, b) => a - b) : lineas.map((_, i) => i);
  let txt = '', cortado = false;
  for (const i of elegidas) {
    if (txt.length + lineas[i].length + 1 > MAX_CARACTERES) { cortado = true; break; }
    txt += lineas[i] + '\n';
  }
  return { texto: txt, lineas: elegidas.length, cortado };
}

const INSTRUCCIONES =
`Eres un ayudante de un ingeniero geotécnico. Recibes texto extraído de un estudio
geotécnico y devuelves la estratigrafía que contenga.

Responde ÚNICAMENTE con un objeto JSON, sin texto alrededor y sin bloques de código:

{"estratos":[{"nombre":"","espesor":0,"desde":null,"hasta":null,"dr":"gran|coh",
  "g":null,"gs":null,"phi":null,"c":null,"cu":null,"N":null}],
 "notas":""}

Reglas:
- Unidades: espesor y cotas en metros; g y gs en kN/m3; phi en grados; c y cu en kPa.
  Si el documento da densidades en t/m3 o g/cm3, conviértelas multiplicando por 9,81.
- Usa null en todo dato que el estudio no dé. No inventes valores ni los estimes:
  el programa los completará y se lo dirá al usuario.
- "dr" es "coh" para suelos cohesivos (arcillas, limos plásticos) y "gran" para
  granulares (arenas, gravas, rellenos granulares). Si no está claro, usa null.
- Ordena los estratos de arriba abajo. Si el estudio da cotas de techo y muro en vez
  de espesores, rellena "desde" y "hasta" y deja "espesor" en null.
- Si hay varios sondeos, toma el que tenga la columna estratigráfica más completa e
  indícalo en "notas".
- Si el texto no contiene ninguna estratigrafía, devuelve {"estratos":[],"notas":"..."}
  explicando brevemente qué has encontrado en su lugar.`;

/** Llama al modelo. Devuelve {ok, estratos, notas, error}. */
async function interpretar(filas) {
  const c = leerConfig();
  if (!c.clave) return { ok: false, error: 'No hay clave configurada.' };
  const { texto, lineas, cortado } = recortar(filas);
  if (!texto.trim()) return { ok: false, error: 'No hay texto que enviar.' };

  let resp;
  try {
    resp = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': c.clave,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: c.modelo || MODELO,
        max_tokens: 4000,
        system: INSTRUCCIONES,
        messages: [{ role: 'user', content: 'Texto del estudio geotécnico:\n\n' + texto }],
      }),
    });
  } catch (e) {
    return { ok: false, error: 'No se ha podido conectar: ' + String(e.message || e) };
  }

  if (!resp.ok) {
    let detalle = '';
    try { detalle = (await resp.json()).error?.message || ''; } catch { /* sin cuerpo */ }
    return { ok: false,
      error: `El servicio ha respondido ${resp.status}${detalle ? ': ' + detalle : ''}` };
  }

  let datos;
  try {
    const j = await resp.json();
    const txt = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const limpio = txt.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
    datos = JSON.parse(limpio);
  } catch (e) {
    return { ok: false, error: 'La respuesta no se ha podido interpretar: ' + String(e.message || e) };
  }

  return {
    ok: true,
    estratos: Array.isArray(datos.estratos) ? datos.estratos : [],
    notas: String(datos.notas || ''),
    enviadas: lineas, cortado,
  };
}

/** Confirmación explícita antes de que nada salga del equipo. */
async function confirmarEnvio(win, filas, nombre) {
  const { lineas, cortado } = recortar(filas);
  const r = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Enviar e interpretar', 'Cancelar'],
    defaultId: 1, cancelId: 1,
    title: 'El estudio va a salir del equipo',
    message: 'Se va a enviar texto del estudio a la API de Anthropic',
    detail: `Archivo: ${nombre || 'documento'}\n`
      + `Se enviarán ${lineas} líneas de texto`
      + (cortado ? ' (recortado al límite de envío)' : '') + '.\n\n'
      + 'Ese texto puede contener datos del cliente y de la obra. Sale de este '
      + 'ordenador y viaja a un servicio externo, que lo procesa según sus propias '
      + 'condiciones.\n\n'
      + 'El resto de la aplicación funciona sin conexión; esto es la excepción.',
  });
  return r.response === 0;
}

function abrirCarpetaConfig() {
  const dir = path.dirname(rutaConfig());
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
}

module.exports = { estado, configurar, interpretar, confirmarEnvio, abrirCarpetaConfig, MODELO };
