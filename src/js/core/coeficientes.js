/* ============================================================
   Validación común de coeficientes (GT-02)
   Un coeficiente de seguridad, parcial o de combinación tiene que ser un número finito
   dentro de su intervalo. Lo que no lo es se rechaza con un error (el cálculo no se
   hace); lo que es válido pero queda por debajo del mínimo de la norma se admite como
   excepción del redactor y se avisa.
   ============================================================ */

const num = v => (v === '' || v === null || v === undefined ? NaN : +v);
const fmt = x => String(x).replace('.', ',');

/** Tipos de coeficiente y su intervalo válido. */
export const TIPOS = {
  fs:      { min: 1, incl: true,  max: 100, txt: 'un coeficiente de seguridad no puede ser menor que 1' },
  parcial: { min: 1, incl: true,  max: 10,  txt: 'un coeficiente parcial desfavorable no puede ser menor que 1' },
  psi:     { min: 0, incl: true,  max: 1,   maxIncl: true, txt: 'un coeficiente de combinación ψ está entre 0 y 1' },
  frac:    { min: 0, incl: false, max: 1,   maxIncl: true, txt: 'tiene que estar entre 0 (sin incluir) y 1' },
  pos:     { min: 0, incl: false, max: 1e9, txt: 'tiene que ser mayor que cero' },
  noneg:   { min: 0, incl: true,  max: 1e9, txt: 'no puede ser negativo' },
};

/**
 * @param {Array<[string, any, keyof TIPOS, number?]>} lista  [nombre, valor, tipo, mínimo de la norma]
 * @returns {{errores: string[], avisos: string[]}}
 */
export function validarCoeficientes(lista, ref = 'CTE DB SE-C, tabla 2.1') {
  const errores = [], avisos = [];
  for (const [nombre, v0, tipo, minNorma] of lista) {
    const T = TIPOS[tipo], v = num(v0);
    if (!Number.isFinite(v)) { errores.push(`${nombre}: «${v0}» no es un número válido.`); continue; }
    const bajo = T.incl ? v < T.min : v <= T.min;
    const alto = T.maxIncl ? v > T.max : v > T.max;
    if (bajo || alto) { errores.push(`${nombre} = ${fmt(v)}: ${T.txt}.`); continue; }
    if (minNorma != null && v < minNorma - 1e-12)
      avisos.push(`${nombre} = ${fmt(v)} queda por debajo del mínimo de ${fmt(minNorma)} (${ref}): se admite como criterio del redactor, que debe justificarlo.`);
  }
  return { errores, avisos };
}

/* ---------- lo que usa cada módulo, según su modo ---------- */

export function coeficientesZapata(n = {}) {
  const L = [['Coeficiente de seguridad a hundimiento', n.hund ?? 3, 'fs', 3],
             ['Coeficiente de seguridad a deslizamiento', n.desliz ?? 1.5, 'fs', 1.5],
             ['Coeficiente de seguridad a vuelco', n.vuelco ?? 2, 'fs', 2],
             ['Coeficiente ψ2 (casi permanente)', n.psi2 ?? 0.3, 'psi'],
             ['Asiento admitido (mm)', n.asiento ?? 25, 'pos'],
             ['Giro admitido (1/n)', n.giro ?? 0, 'noneg'],
             ['Coeficiente m de la profundidad de influencia', n.m ?? 0.2, 'frac']];
  const r = validarCoeficientes(L);
  if (n.excentricidad != null && ![3, 4, 6].includes(+n.excentricidad)) r.errores.push('La excentricidad admitida tiene que ser B/3, B/4 o B/6.');
  return r;
}

export function coeficientesMuro(m) {
  const n = m.normativa || {}, L = [['Coeficiente ψ2 (casi permanente)', (m.hip || {}).psi2 ?? 0.3, 'psi']];
  if (n.marco === 'man') L.push(
    ['Coeficiente de seguridad a vuelco', n.vuelco ?? 2, 'fs', 2],
    ['Coeficiente de seguridad a deslizamiento', n.desliz ?? 1.5, 'fs', 1.5],
    ['Coeficiente de seguridad a hundimiento', n.hund ?? 3, 'fs', 3],
    ['Coeficiente de seguridad de la estabilidad global', n.glo ?? 1.8, 'fs', 1.8],
    ['γG', n.gG ?? 1.35, 'parcial'], ['γQ', n.gQ ?? 1.5, 'parcial']);
  return validarCoeficientes(L);
}

export function coeficientesLosa(n = {}, conSadm = true) {
  return validarCoeficientes([...(conSadm ? [['Tensión admisible (kPa)', n.sadm ?? 200, 'pos']] : []),
    ['Coeficiente ψ2 (casi permanente)', n.psi2 ?? 0.3, 'psi'],
    ['Distorsión angular admitida (1/n)', n.distorsion ?? 500, 'pos'],
    ['Asiento admitido (mm)', n.asiento ?? 50, 'pos'],
    ['Simplificación del armado (%)', n.simplificar ?? 25, 'noneg']]);
}

export function coeficientesPantalla(n = {}) {
  const marco = n.marco || 'cte', L = [];
  if (marco === 'man' || marco === 'asd') L.push(
    ['Coeficiente de seguridad de la estabilidad global', n.glo, 'fs', marco === 'asd' ? null : 1.8],
    ['Coeficiente de seguridad a sifonamiento', n.sif, 'fs'],
    ['Coeficiente de seguridad del fondo', n.fon, 'fs'],
    ['Coeficiente de seguridad del pasivo', n.pas, 'fs']);
  if (marco === 'lsd' || marco === 'man') L.push(
    ['γφ', n.gPhi ?? 1.25, 'parcial'], ['γc', n.gC ?? 1.25, 'parcial'], ['γcu', n.gCu ?? 1.4, 'parcial'],
    ['γG', n.gG ?? 1.35, 'parcial'], ['γQ', n.gQ ?? 1.5, 'parcial'], ['γR', n.gR ?? 1.4, 'parcial']);
  if (marco === 'lsd') L.push(['Coeficiente de la estabilidad global', n.glo ?? 1, 'fs'],
    ['Coeficiente a sifonamiento', n.sif ?? 1.5, 'fs'], ['Coeficiente del fondo', n.fon ?? 1, 'fs']);
  if (marco === 'geo5') {
    const G = n.g5 || {};
    L.push(['FS del voladizo', G.fs ?? 1, 'fs'], ['Reducción de la pasiva', G.reduc ?? 0.6, 'frac'],
      ['FS de la estabilidad global', G.glo ?? 1.5, 'fs'], ['FS a sifonamiento', G.sif ?? 2, 'fs'], ['FS del fondo', G.fon ?? 2, 'fs']);
  }
  if (n.des != null && n.des !== '') L.push(['Desplazamiento admitido (% de H)', n.des, 'pos']);
  return validarCoeficientes(L.filter(([, v]) => v !== undefined));
}
