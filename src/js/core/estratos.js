/* ============================================================
   Esquema común de los estratos (GT-22)
   Lo mismo en pantalla, muro, zapata y losa: cada parámetro, si está, tiene que ser un
   número finito dentro de su intervalo físico, en las unidades del programa; los que el
   módulo necesita tienen que estar. Los intervalos cogen todo el catálogo de suelos y
   dejan fuera los errores típicos de unidades (γ en kg/m³ o en t/m³, E en kPa).
   ============================================================ */

/** [clave, nombre, unidad, mínimo, máximo, mínimo incluido] */
export const PARAMETROS = {
  e:   ['espesor', 'm', 0, 500, false],
  g:   ['γ', 'kN/m³', 9, 30, true],
  gs:  ['γsat', 'kN/m³', 9, 30, true],
  phi: ['φ′', '°', 0, 50, true],
  c:   ['c′', 'kPa', 0, 1000, true],
  cu:  ['cu', 'kPa', 0, 2000, true],
  N:   ['N (SPT)', 'golpes', 0, 200, true],
  dd:  ['δ/φ′', '', 0, 1, true],
  kh:  ['módulo de balasto', 'kN/m³', 0, 1e7, false],
  E:   ['módulo E', 'MPa', 0, 5000, false],
  nu:  ['ν', '', 0, 0.5, true],
  Cc:  ['Cc', '', 0, 10, true],
  Cs:  ['Cs', '', 0, 10, true],
  e0:  ['e0', '', 0, 20, false],
  OCR: ['OCR', '', 1, 100, true],
};

const vacio = v => v === undefined || v === null || v === '';
const fmt = x => String(x).replace('.', ',');

/**
 * @param {object[]} estratos
 * @param {string[]} oblig  parámetros que el módulo necesita
 * @returns {string[]} errores
 * @param {{cuCoh?: boolean}} o  cuCoh: un estrato cohesivo necesita cu > 0
 */
export function validarEstratos(estratos, oblig = ['e', 'g'], o = {}) {
  const err = [];
  if (!Array.isArray(estratos) || !estratos.length) return ['Debe definirse al menos un estrato.'];
  estratos.forEach((s, i) => {
    const q = `Estrato ${i + 1}`;
    if (!s || typeof s !== 'object') { err.push(`${q}: no es un estrato válido.`); return; }
    const faltan = oblig.filter(k => vacio(s[k]));
    if (faltan.length) err.push(`${q}: faltan datos (${faltan.map(k => (PARAMETROS[k] || [k])[0]).join(', ')}).`);
    if (s.dr !== undefined && s.dr !== 'gran' && s.dr !== 'coh') err.push(`${q}: comportamiento no definido.`);
    for (const [k, [nom, ud, min, max, minIncl]] of Object.entries(PARAMETROS)) {
      if (vacio(s[k])) continue;
      const v = +s[k];
      if (!Number.isFinite(v)) { err.push(`${q}: ${nom} = «${s[k]}» no es un número válido.`); continue; }
      if ((minIncl ? v < min : v <= min) || v > max)
        err.push(`${q}: ${nom} = ${fmt(v)}${ud ? ' ' + ud : ''} fuera de rango (${minIncl ? '' : '> '}${fmt(min)} a ${fmt(max)}${ud ? ' ' + ud : ''}).`);
    }
    if (Number.isFinite(+s.g) && Number.isFinite(+s.gs) && !vacio(s.gs) && +s.gs < +s.g) err.push(`${q}: γsat debe ser mayor o igual que γ.`);
    if (s.dr === 'coh' && o.cuCoh && !(+s.cu > 0)) err.push(`${q}: un estrato cohesivo necesita cu > 0.`);
    if (+s.Cc > 0 && !(+s.e0 > 0)) err.push(`${q}: con Cc hace falta el índice de huecos e0.`);
  });
  return err;
}
