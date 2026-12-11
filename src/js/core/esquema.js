/* ============================================================
   Esquema del archivo de proyecto (GT-25)
   ------------------------------------------------------------
   Antes de migrar se comprueba la forma del archivo y se da un error
   claro: un objeto (no null, no lista, no texto); el módulo, si viene,
   uno de los conocidos; el esquema, un entero ≥ 1 y no más nuevo que
   el de esta versión; y las secciones conocidas, objetos (los estratos,
   una lista).
   ============================================================ */
export const MODULOS_PROYECTO = ['hinca', 'muro', 'zapata', 'losa'];
const nombre = { hinca: 'pantallas', muro: 'muros', zapata: 'zapatas', losa: 'losas' };

const tipo = x => (x === null ? 'null' : Array.isArray(x) ? 'una lista' : typeof x === 'object' ? 'un objeto' : typeof x);
const plano = x => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * @param {any} p  el archivo ya leído (JSON)
 * @param {{modulo:string, ESQUEMA:number, secciones?:string[], listas?:string[]}} o
 * @returns {object} el mismo p (lanza Error con un mensaje claro si no vale)
 */
export function validarProyecto(p, o) {
  if (!plano(p)) throw new Error(`El archivo no es un proyecto de GeoTrack: contiene ${tipo(p)} en lugar de un objeto.`);
  if (p.modulo != null && !MODULOS_PROYECTO.includes(p.modulo))
    throw new Error(`El proyecto es de un tipo desconocido («${String(p.modulo).slice(0, 40)}»): esta versión abre ${MODULOS_PROYECTO.join(', ')}.`);
  if (o.modulo && p.modulo != null && p.modulo !== o.modulo)
    throw new Error(`El proyecto es del módulo de ${nombre[p.modulo] || p.modulo}, no del de ${nombre[o.modulo] || o.modulo}.`);
  if (p.esquema !== undefined) {
    const v = p.esquema;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1)
      throw new Error(`La versión de esquema del proyecto no es válida (${JSON.stringify(v)}): tiene que ser un número entero desde 1.`);
    if (v > o.ESQUEMA)
      throw new Error(`El proyecto se guardó con una versión más nueva de GeoTrack (esquema ${v}; esta lee hasta el ${o.ESQUEMA}). Actualiza GeoTrack para abrirlo.`);
  }
  /* GT2-02: una sección null no se rellena en silencio con los datos de ejemplo
     (la aplicación nunca guarda secciones vacías) */
  for (const s of o.secciones || [])
    if (p[s] !== undefined && !plano(p[s])) throw new Error(`La sección «${s}» del proyecto no es válida: contiene ${tipo(p[s])}.`);
  for (const s of o.listas || [])
    if (p[s] !== undefined && p[s] !== null && !Array.isArray(p[s])) throw new Error(`«${s}» del proyecto tiene que ser una lista y contiene ${tipo(p[s])}.`);
  return p;
}

/** Lee el texto de un .hinca y devuelve el módulo y los datos, o un error claro. */
export function leerProyecto(texto) {
  let d;
  try { d = JSON.parse(texto); } catch (e) { throw new Error('El archivo no es JSON válido: ' + e.message); }
  validarProyecto(d, { ESQUEMA: Infinity });
  const nf = noFinito(d);
  if (nf) throw new Error(`El proyecto tiene un número fuera de rango en «${nf}»: no se puede abrir.`);
  return { modulo: d.modulo || 'hinca', datos: d };
}

/* GT2-02: JSON no tiene infinito, pero un número desmesurado (1e400) se lee como tal.
   Devuelve la ruta del primer valor numérico no finito, o null. */
function noFinito(x, ruta = '') {
  if (typeof x === 'number') return Number.isFinite(x) ? null : (ruta || '(raíz)');
  if (Array.isArray(x)) { for (let i = 0; i < x.length; i++) { const r = noFinito(x[i], `${ruta}[${i}]`); if (r) return r; } return null; }
  if (x && typeof x === 'object') { for (const k of Object.keys(x)) { const r = noFinito(x[k], ruta ? ruta + '.' + k : k); if (r) return r; } }
  return null;
}
