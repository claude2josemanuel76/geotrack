/* ============================================================
   Seguridad del proceso principal (GT-18, GT-19)
   ------------------------------------------------------------
   Funciones puras, sin Electron, para poder probarlas en Node:
   · qué direcciones se abren fuera (solo https: y mailto:) y a dónde
     puede navegar la ventana (solo a su propio index.html);
   · quién puede llamar por IPC (la ventana principal, su marco principal
     y el index.html de la aplicación);
   · forma y tamaño de los argumentos de cada llamada y de los catálogos.
   ============================================================ */
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const PROTOCOLOS_EXTERNOS = new Set(['https:', 'mailto:']);
const LIMITES = {
  proyecto: 50 * 1024 * 1024,   // .hinca (texto JSON)
  ficha: 5 * 1024 * 1024,       // .gtficha
  bulbo: 2 * 1024 * 1024,       // .bulbo de GeoTrack Bulbo
  texto: 5 * 1024 * 1024,       // texto de un estudio
  nombre: 200,                  // nombre de archivo propuesto
  suelo: 16 * 1024,             // un suelo propio (JSON)
  vehiculo: 64 * 1024,          // un vehículo propio (JSON)
  ejemplos: 5000, ejemplo: 2000,// aprendizaje del lector de estudios
  catalogo: 2 * 1024 * 1024,    // un catálogo .json
  filas: 20000,
};

function urlExternaPermitida(url) {
  try { const u = new URL(String(url)); return PROTOCOLOS_EXTERNOS.has(u.protocol) && (u.protocol !== 'https:' || !!u.hostname); }
  catch { return false; }
}

/** La URL de la propia interfaz (sin el ancla). */
const urlIndex = dirSrc => pathToFileURL(path.join(dirSrc, 'index.html')).href;
const sinAncla = u => String(u).split('#')[0];
function navegacionPermitida(url, index) { return sinAncla(url) === sinAncla(index); }

/** El emisor de una llamada IPC: la ventana principal, su marco principal y la interfaz propia. */
function emisorValido(e, win, index) {
  if (!e || !win || win.isDestroyed?.()) return false;
  if (e.sender !== win.webContents) return false;
  const f = e.senderFrame;
  if (!f || f !== win.webContents.mainFrame) return false;
  return navegacionPermitida(f.url, index);
}

class ErrorArgumento extends Error {}
const falla = m => { throw new ErrorArgumento(m); };
function texto(x, max, nombre) {
  if (typeof x !== 'string') falla(`${nombre}: tiene que ser texto`);
  if (x.length > max) falla(`${nombre}: demasiado grande (${x.length} > ${max})`);
  return x;
}
const textoOpcional = (x, max, nombre) => (x == null ? '' : texto(x, max, nombre));
const logico = x => x === true;
const tamJSON = x => { try { return JSON.stringify(x).length; } catch { return Infinity; } };
const plano = x => !!x && typeof x === 'object' && !Array.isArray(x) && Object.getPrototypeOf(x) === Object.prototype;

function suelo(x) {
  if (!plano(x)) falla('suelo: tiene que ser un objeto');
  if (tamJSON(x) > LIMITES.suelo) falla('suelo: demasiado grande');
  if (typeof x.n !== 'string' || !x.n.trim() || x.n.length > 120) falla('suelo: nombre no válido');
  for (const [k, v] of Object.entries(x)) {
    if (v !== null && !['string', 'number', 'boolean'].includes(typeof v)) falla(`suelo: el campo ${k} no es un valor simple`);
    if (typeof v === 'number' && !Number.isFinite(v)) falla(`suelo: el campo ${k} no es un número finito`);
  }
  return x;
}
function vehiculo(x) {
  if (!plano(x)) falla('vehículo: tiene que ser un objeto');
  if (tamJSON(x) > LIMITES.vehiculo) falla('vehículo: demasiado grande');
  if (typeof x.nombre !== 'string' || !x.nombre.trim() || x.nombre.length > 120) falla('vehículo: nombre no válido');
  return x;
}
function ejemplos(x) {
  if (!Array.isArray(x) || x.length > LIMITES.ejemplos) falla('ejemplos: lista no válida');
  for (const e of x) if (!plano(e) || typeof e.texto !== 'string' || e.texto.length > LIMITES.ejemplo || typeof e.clase !== 'string' || e.clase.length > 60) falla('ejemplos: elemento no válido');
  return x;
}
function filas(x) {
  if (!Array.isArray(x) || x.length > LIMITES.filas) falla('filas: lista no válida');
  if (tamJSON(x) > LIMITES.texto) falla('filas: demasiado grandes');
  return x;
}

/* ---------------- catálogos ---------------- */
const CLAVES_CATALOGO = { aceros: 'aceros', carriles: 'carriles', celosias: 'celosias', hincados: 'hincados',
  suelos: 'suelos', tablestacas: 'perfiles', vehiculos: 'vehiculos', vigas: 'vigas' };
/** Errores de un catálogo ya leído (vacío si vale). */
function erroresCatalogo(cat, bytes = 0) {
  const err = [];
  if (bytes > LIMITES.catalogo) err.push(`demasiado grande (${Math.round(bytes / 1024)} KB > ${LIMITES.catalogo / 1024} KB)`);
  if (!plano(cat)) return [...err, 'no es un objeto JSON'];
  const clave = CLAVES_CATALOGO[cat.tipo];
  if (!clave) err.push(`tipo desconocido «${cat.tipo}» (admitidos: ${Object.keys(CLAVES_CATALOGO).join(', ')})`);
  else if (!Array.isArray(cat[clave])) err.push(`falta la lista «${clave}»`);
  else if (cat[clave].some(e => !plano(e))) err.push(`la lista «${clave}» tiene elementos que no son objetos`);
  if (cat.nombre != null && typeof cat.nombre !== 'string') err.push('el nombre no es texto');
  return err;
}

module.exports = { PROTOCOLOS_EXTERNOS, LIMITES, urlExternaPermitida, urlIndex, navegacionPermitida, emisorValido,
  ErrorArgumento, texto, textoOpcional, logico, suelo, vehiculo, ejemplos, filas, CLAVES_CATALOGO, erroresCatalogo };
