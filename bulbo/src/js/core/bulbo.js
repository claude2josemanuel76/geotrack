/* ============================================================
   GeoTrack Bulbo · Rozamiento del bulbo con el terreno
   ------------------------------------------------------------
   Guía para el diseño y la ejecución de anclajes al terreno en
   obras de carretera (Ministerio de Fomento, DGC, 2001),
   apartado 3.2.2.2: evaluación de la estabilidad del anclaje.

   1 · Mayoración de la carga:      P_Nd = F1 · P_N      (tabla 3.1)
   2 · Acero del tirante:           P_Nd/A_T ≤ f_pk/γ, f_yk/γ
   3 · Tendón dentro de la lechada: P_Nd/(L_b·p_T) ≤ τ_lim/1,2
   4 · Arrancamiento del bulbo:     P_Nd/(π·D_N·L_b) ≤ a_adm

   La adherencia admisible a_adm sale, por orden de preferencia:
     a) de ensayos de investigación o de adecuación;
     b) en presiones efectivas: a_adm = c′/F2c + σ′·tgφ′/F2φ;
     c) de los ábacos (figuras 3.2 a 3.5) o de la tabla 3.3:
        a_adm = a_lim / F3.
   Y nunca por encima de la a_lim de los ábacos o de la tabla 3.3.

   Unidades: fuerzas en kN, longitudes en m, A_T en mm²,
   tensiones y adherencias en MPa.
   ============================================================ */

/* Tabla 3.1 (F1), tabla 3.2 (F3) y 3.2.2.2.2 (acero). */
export const TIPO_ANCLAJE = {
  provisional: { nom: 'provisional', F1: 1.20, F3: 1.45, gpk: 1.25, gyk: 1.10 },
  permanente:  { nom: 'permanente',  F1: 1.50, F3: 1.65, gpk: 1.30, gyk: 1.15 },
};
/* 3.2.2.2.4 b): minoración en presiones efectivas. */
export const F2C = 1.60;
export const F2PHI = 1.35;
/* 3.2.2.2.3: minoración de la adherencia tendón-lechada y longitud
   a partir de la cual el exceso de bulbo se reduce por 0,70. */
export const GAMMA_TENDON = 1.2;
export const LB_ROTURA_PROGRESIVA = 14;
export const K_ROTURA_PROGRESIVA = 0.70;

/* Procedimientos de inyección (capítulo 2 de la Guía). */
export const INYECCION = {
  IU:  'Inyección única global (tipos 1, 3, 5 y 7)',
  IR:  'Inyección repetitiva (tipos 2A, 4A, 6A y 8A)',
  IRS: 'Inyección repetitiva y selectiva (tipos 2B, 4B, 6B y 8B)',
};

/* Ábacos de adherencia límite, digitalizados de las figuras 3.2 a 3.5 de
   la Guía (escala calibrada con las marcas de los ejes; precisión del
   orden de ±0,01 MPa). Cada curva es una poligonal [p_l (MPa), a_lim (MPa)].
   La segunda escala de abscisas de cada figura es solo una ayuda de
   lectura, no una correlación (lo dice la propia Guía): p_l = k · x.  */
export const ABACOS = {
  arenas: {
    fig: '3.2', nom: 'Arenas y gravas',
    alt: { v: 'N', nom: 'N (SPT)', k: 1 / 20, ud: 'golpes' },
    plMax: 7,
    curvas: {
      IRS: [[0.5, 0.147], [2.75, 0.626], [7, 0.626]],
      IR:  [[0.5, 0.100], [3.17, 0.500], [7, 0.500]],
      IU:  [[0.5, 0.053], [3.41, 0.401], [7, 0.401]],
    },
  },
  arcillas: {
    fig: '3.3', nom: 'Arcillas y limos',
    alt: { v: 'qu', nom: 'q_u', k: 5, ud: 'MPa' },
    plMax: 2.3,
    curvas: {
      IRS: [[0.25, 0.127], [0.5, 0.200], [0.7, 0.237], [1.0, 0.281], [1.83, 0.400], [2.3, 0.400]],
      IR:  [[0.3, 0.076], [0.4, 0.105], [0.6, 0.142], [2.06, 0.300], [2.3, 0.300]],
      IU:  [[0.3, 0.052], [0.5, 0.075], [0.7, 0.091], [2.25, 0.200], [2.3, 0.200]],
    },
  },
  margas: {
    fig: '3.4', nom: 'Margas, margas yesíferas y margas calcáreas',
    alt: { v: 'qu', nom: 'q_u', k: 2.5, ud: 'MPa' },
    plMax: 14,
    curvas: {
      IRS: [[1.0, 0.332], [5.39, 0.747], [14, 0.747]],
      IR:  [[1.0, 0.257], [7.28, 0.649], [14, 0.649]],
      IU:  [[1.5, 0.199], [8.34, 0.600], [14, 0.600]],
    },
  },
  rocaAlterada: {
    fig: '3.5', nom: 'Roca alterada (grado IV o superior, ISRM)',
    alt: { v: 'qu', nom: 'q_u', k: 2.5, ud: 'MPa' },
    plMax: 14,
    curvas: {
      IRS: [[0.5, 0.200], [4.79, 1.000], [14, 1.000]],
      IR:  [[2.0, 0.368], [5.38, 0.854], [14, 0.854]],
      IU:  [[2.0, 0.309], [5.99, 0.708], [14, 0.708]],
    },
  },
};

/* Tabla 3.3: roca poco alterada (grado ≤ III, ISRM), solo inyección IU. */
export const TABLA_33 = {
  granitos:  { nom: 'Granitos, basaltos, calizas',     min: 1.0, max: 5.0 },
  areniscas: { nom: 'Areniscas, esquistos, pizarras',  min: 0.7, max: 2.5 },
};

const num = v => (v === null || v === undefined || v === '' ? NaN : +v);

/** Interpolación lineal en una poligonal; null fuera de [x0, xn]. */
export function interpolar(pts, x) {
  if (!(x >= pts[0][0]) || x > pts[pts.length - 1][0]) return null;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return null;
}

/**
 * Adherencia límite de un ábaco.
 * @param {string} terreno  arenas | arcillas | margas | rocaAlterada
 * @param {string} iny      IU | IR | IRS
 * @param {{pl?:number, N?:number, qu?:number}} d  dato de entrada (p_l tiene preferencia)
 * @returns {{aLim:number|null, pl:number|null, entrada:string, fuera:null|'bajo'|'alto', aviso:string|null}}
 */
export function aLimAbaco(terreno, iny, d = {}) {
  const A = ABACOS[terreno];
  if (!A) throw new Error(`Terreno desconocido: ${terreno}`);
  const pts = A.curvas[iny];
  if (!pts) throw new Error(`Inyección desconocida: ${iny}`);
  let pl = num(d.pl), entrada = 'p_l';
  if (!(pl >= 0)) {
    const x = num(d[A.alt.v]);
    if (!(x >= 0)) return { aLim: null, pl: null, entrada: null, fuera: null,
      aviso: `Falta p_l o ${A.alt.nom} para leer la figura ${A.fig}.` };
    pl = x * A.alt.k; entrada = A.alt.nom;
  }
  const x0 = pts[0][0], xn = pts[pts.length - 1][0];
  if (pl < x0) return { aLim: null, pl, entrada, fuera: 'bajo',
    aviso: `p_l = ${pl.toFixed(2)} MPa queda por debajo del inicio de la curva ${iny} de la figura ${A.fig} (${x0} MPa): el ábaco no da valor; terreno no apto o hacen falta ensayos.` };
  if (pl > xn) return { aLim: pts[pts.length - 1][1], pl, entrada, fuera: 'alto',
    aviso: `p_l = ${pl.toFixed(2)} MPa pasa del final de la figura ${A.fig}; se toma la meseta de la curva ${iny}.` };
  return { aLim: interpolar(pts, pl), pl, entrada, fuera: null, aviso: null };
}

/**
 * Adherencia límite en roca poco alterada (tabla 3.3). Solo IU.
 * @param {string} roca  granitos | areniscas
 * @param {number} [valor] valor elegido dentro del intervalo; por defecto el mínimo
 */
export function aLimTabla33(roca, valor) {
  const T = TABLA_33[roca];
  if (!T) throw new Error(`Roca desconocida: ${roca}`);
  const v = num(valor);
  if (!isFinite(v)) return { aLim: T.min, aviso: null };
  if (v < T.min || v > T.max) return { aLim: Math.min(T.max, Math.max(T.min, v)),
    aviso: `${v} MPa está fuera del intervalo de la tabla 3.3 (${T.min}–${T.max} MPa); se ajusta.` };
  return { aLim: v, aviso: null };
}

/**
 * Tensión vertical efectiva a la profundidad z (kPa).
 * @param {{e:number, g:number, gs?:number}[]} estratos  espesor (m), γ y γ_sat (kN/m³)
 * @param {number} z    profundidad (m) desde la superficie
 * @param {number} [nf] profundidad del nivel freático (m); sin agua si se omite
 */
export function tensionEfectiva(estratos, z, nf = Infinity, gw = 9.81) {
  let s = 0, a = 0;
  for (const E of estratos) {
    if (a >= z) break;
    const b = Math.min(a + E.e, z);
    const seco = Math.max(0, Math.min(b, nf) - a);
    const sat = (b - a) - seco;
    s += seco * E.g + sat * ((E.gs ?? E.g) - gw);
    a = b;
  }
  if (z > a) {                       // por debajo del último estrato, sigue el último
    const E = estratos[estratos.length - 1];
    const seco = Math.max(0, Math.min(z, nf) - a), sat = (z - a) - seco;
    s += seco * E.g + sat * ((E.gs ?? E.g) - gw);
  }
  return s;
}

/**
 * Adherencia admisible en presiones efectivas (3.2.2.2.4 b).
 * σ′ = tensión efectiva en el centro del bulbo + 1/3 de la presión de inyección.
 * @param {{c:number, phi:number, sv:number, pIny?:number}} o  c′ y σ′v en kPa, φ′ en grados, p_iny en kPa
 * @returns {{aAdm:number, sigma:number}} a_adm en MPa, σ′ en kPa
 */
export function aAdmEfectivas(o) {
  const c = num(o.c) || 0, phi = num(o.phi) || 0, sv = num(o.sv) || 0, p = num(o.pIny) || 0;
  const sigma = sv + p / 3;
  const aAdm = (c / F2C + sigma * Math.tan(phi * Math.PI / 180) / F2PHI) / 1000;
  return { aAdm, sigma };
}

/**
 * Adherencia admisible de un tramo de bulbo con el método elegido, con el
 * tope de la a_lim de los ábacos o de la tabla 3.3.
 * @param {object} t
 *   metodo: 'ensayo' | 'efectivas' | 'abaco' | 'tabla33'
 *   tipo: 'provisional' | 'permanente'
 *   ensayo:  { aAdm }                       (MPa)
 *   efectivas: { c, phi, sv, pIny }         (kPa, grados)
 *   abaco:   { terreno, iny, pl|N|qu }
 *   tabla33: { roca, valor }
 *   El tope se lee de abaco o tabla33 cuando vienen, aunque el método sea otro.
 */
export function adherenciaAdmisible(t) {
  const T = TIPO_ANCLAJE[t.tipo];
  if (!T) throw new Error(`Tipo de anclaje desconocido: ${t.tipo}`);
  const avisos = [];
  let tope = null, origenTope = null;
  if (t.abaco && t.abaco.terreno) {
    const r = aLimAbaco(t.abaco.terreno, t.abaco.iny, t.abaco);
    if (r.aviso) avisos.push(r.aviso);
    if (r.aLim !== null) { tope = r.aLim; origenTope = `figura ${ABACOS[t.abaco.terreno].fig} (${t.abaco.iny})`; }
  }
  if (t.tabla33 && t.tabla33.roca) {
    if (t.abaco && t.abaco.iny && t.abaco.iny !== 'IU') avisos.push('La tabla 3.3 es para inyección única global IU.');
    const r = aLimTabla33(t.tabla33.roca, t.tabla33.valor);
    if (r.aviso) avisos.push(r.aviso);
    tope = r.aLim; origenTope = 'tabla 3.3';
  }

  let aAdm = null, detalle = {};
  if (t.metodo === 'ensayo') {
    aAdm = num(t.ensayo && t.ensayo.aAdm);
    if (!(aAdm > 0)) { aAdm = null; avisos.push('Falta la adherencia admisible de los ensayos.'); }
  } else if (t.metodo === 'efectivas') {
    const r = aAdmEfectivas(t.efectivas || {});
    aAdm = r.aAdm; detalle = { sigma: r.sigma };
    if (tope === null) avisos.push('Sin ábaco ni tabla 3.3 no se puede comprobar el tope de la adherencia límite.');
  } else if (t.metodo === 'abaco' || t.metodo === 'tabla33') {
    if (tope !== null) aAdm = tope / T.F3;
    detalle = { aLim: tope, F3: T.F3 };
  } else throw new Error(`Método desconocido: ${t.metodo}`);

  let limitada = false;
  if (aAdm !== null && tope !== null && aAdm > tope) { aAdm = tope; limitada = true;
    avisos.push(`La adherencia admisible se limita a la adherencia límite de la ${origenTope}: ${tope.toFixed(3)} MPa.`); }
  return { aAdm, metodo: t.metodo, tope, origenTope, limitada, avisos, ...detalle };
}

/** Perímetro nominal del tirante, p_T = 2·√(π·A_T)  (mm). */
export const perimetroTirante = AT => 2 * Math.sqrt(Math.PI * AT);
/** Adherencia límite tendón-lechada, τ_lim = 6,9·(f_ck/22,5)^(2/3)  (MPa). */
export const tauLimLechada = fck => 6.9 * Math.pow(fck / 22.5, 2 / 3);
/** Longitud de cálculo para la adherencia tendón-lechada: el exceso sobre 14 m, por 0,70. */
export const longitudTendon = Lb => (Lb <= LB_ROTURA_PROGRESIVA ? Lb
  : LB_ROTURA_PROGRESIVA + K_ROTURA_PROGRESIVA * (Lb - LB_ROTURA_PROGRESIVA));

/**
 * Comprobación completa de un anclaje (3.2.2.2.1 a 3.2.2.2.4).
 * @param {object} o
 *   tipo: 'provisional' | 'permanente'
 *   PN: carga nominal (kN)
 *   AT: sección del tirante (mm²); fpk, fyk (MPa)
 *   fck: resistencia de la lechada a 28 días (MPa)
 *   DN: diámetro nominal del bulbo (m)
 *   tramos: [{ l (m), aAdm (MPa), nom? }]   bulbo a lo largo de uno o varios estratos
 */
export function comprobarAnclaje(o) {
  const T = TIPO_ANCLAJE[o.tipo];
  if (!T) throw new Error(`Tipo de anclaje desconocido: ${o.tipo}`);
  const PN = num(o.PN), AT = num(o.AT), DN = num(o.DN), fck = num(o.fck);
  const tramos = (o.tramos || []).filter(x => num(x.l) > 0);
  const Lb = tramos.reduce((s, x) => s + num(x.l), 0);
  const PNd = T.F1 * PN;

  /* 2 · acero */
  const sigmaT = PNd * 1000 / AT;                          // MPa
  const lims = [];
  if (num(o.fpk) > 0) lims.push({ nom: `f_pk/${T.gpk}`, v: num(o.fpk) / T.gpk });
  if (num(o.fyk) > 0) lims.push({ nom: `f_yk/${T.gyk}`, v: num(o.fyk) / T.gyk });
  const limAcero = lims.length ? Math.min(...lims.map(x => x.v)) : NaN;
  const acero = { sigma: sigmaT, lims, lim: limAcero, util: sigmaT / limAcero, cumple: sigmaT <= limAcero };

  /* 3 · tendón en la lechada */
  const pT = perimetroTirante(AT);                          // mm
  const LbT = longitudTendon(Lb);
  const tauLim = tauLimLechada(fck);
  const tauD = PNd * 1000 / (LbT * 1000 * pT);              // MPa
  const tendon = { pT, Lb: LbT, tauLim, lim: tauLim / GAMMA_TENDON, tau: tauD,
    util: tauD / (tauLim / GAMMA_TENDON), cumple: tauD <= tauLim / GAMMA_TENDON };

  /* 4 · arrancamiento: P_Nd ≤ Σ π·D_N·l_i·a_adm,i  (con un solo tramo es la
     expresión de la Guía; con varios, la integral de la adherencia) */
  const R = tramos.reduce((s, x) => s + Math.PI * DN * num(x.l) * num(x.aAdm) * 1000, 0);  // kN
  const aMedia = Lb > 0 ? R / (Math.PI * DN * Lb * 1000) : NaN;
  const aD = Lb > 0 ? PNd / (Math.PI * DN * Lb * 1000) : NaN;           // MPa
  const arranque = { R, aD, aMedia, util: PNd / R, cumple: PNd <= R };

  /* Longitudes de bulbo estrictas (sin redondeo) */
  const LbArr = aMedia > 0 ? PNd / (Math.PI * DN * aMedia * 1000) : NaN;
  const Lt = PNd / (pT / 1000 * tauLim / GAMMA_TENDON * 1000);         // m, sin reducir
  const LbTen = Lt <= LB_ROTURA_PROGRESIVA ? Lt
    : LB_ROTURA_PROGRESIVA + (Lt - LB_ROTURA_PROGRESIVA) / K_ROTURA_PROGRESIVA;

  const avisos = [];
  if (Lb > 0 && Lb < 3) avisos.push('Bulbo de menos de 3 m: poco fiable (UNE-EN 1537).');
  if (Lb > 10) avisos.push('Bulbo de más de 10 m: puede no movilizarse entero; conviene confirmarlo con ensayos.');

  return { tipo: T.nom, F1: T.F1, PN, PNd, Lb, DN, acero, tendon, arranque,
    LbNecesaria: { arrancamiento: LbArr, tendon: LbTen, gobierna: Math.max(LbArr || 0, LbTen || 0) },
    cumple: acero.cumple && tendon.cumple && arranque.cumple, avisos };
}
