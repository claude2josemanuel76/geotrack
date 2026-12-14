/* ============================================================
   HINCA Suite · Losas · Armado y punzonamiento
   ------------------------------------------------------------
   · Momentos de cálculo de Wood-Armer: de mx, my y mxy salen los
     momentos que tiene que resistir la armadura en x y en y, en la
     cara inferior y en la superior, sin dejar ninguna dirección
     sin cubrir.
   · Armadura, de más sencilla a más ajustada:
       'unica'     la misma malla en las cuatro capas;
       'caras'     una malla por cara, igual en x y en y;
       'refuerzo'  la malla base con la cuantía mínima y, en cada cara,
                   un mismo refuerzo en x y en y donde no basta;
       'capas'     la base y un refuerzo distinto en cada capa (el
                   armado más ajustado).
     El cálculo se queda con la más sencilla que no pase del acero
     de la más ajustada más el porcentaje admitido (25 %).
   · Punzonamiento en cada pilar, UNE-EN 1992-1-1 6.4.4 para losas
     de cimentación: se descuenta la reacción del terreno dentro
     del perímetro de control y se busca el perímetro pésimo entre
     la cara del pilar y 2d. Con momentos en el pilar, β sale de
     6.4.3(3); si el hormigón no basta, se dimensionan los cercos
     (6.4.5 y 9.4.3).
   ============================================================ */
import { armaduraFlexion, elegirBarras, aberturaFisura } from '../muro/seccion.js';
import { areaPorMetro, areaBarra, GAMMA_C, GAMMA_S } from '../muro/materiales.js';

/**
 * Momentos de Wood-Armer. Positivos con tracción abajo.
 * @returns {{xb, yb, xt, yt}}  inferiores (≥ 0) y superiores (≤ 0), kN·m/m
 */
export function woodArmer(mx, my, mxy) {
  const a = Math.abs(mxy);
  let xb = mx + a, yb = my + a;
  if (xb < 0 && yb < 0) { xb = 0; yb = 0; }
  else if (xb < 0) { xb = 0; yb = Math.abs(mx) > 1e-12 ? my + Math.abs(mxy * mxy / mx) : my + a; }
  else if (yb < 0) { yb = 0; xb = Math.abs(my) > 1e-12 ? mx + Math.abs(mxy * mxy / my) : mx + a; }
  let xt = mx - a, yt = my - a;
  if (xt > 0 && yt > 0) { xt = 0; yt = 0; }
  else if (xt > 0) { xt = 0; yt = Math.abs(mx) > 1e-12 ? my - Math.abs(mxy * mxy / mx) : my - a; }
  else if (yt > 0) { yt = 0; xt = Math.abs(my) > 1e-12 ? mx - Math.abs(mxy * mxy / my) : mx - a; }
  return { xb: Math.max(xb, 0), yb: Math.max(yb, 0), xt: Math.min(xt, 0), yt: Math.min(yt, 0) };
}

/* Las cuatro capas: la x es la exterior en cada cara y la y va por dentro. */
export const CAPAS = [
  { id: 'xb', nom: 'Inferior · dirección x', cara: 'inf', dir: 'x' },
  { id: 'yb', nom: 'Inferior · dirección y', cara: 'inf', dir: 'y' },
  { id: 'xt', nom: 'Superior · dirección x', cara: 'sup', dir: 'x' },
  { id: 'yt', nom: 'Superior · dirección y', cara: 'sup', dir: 'y' },
];

/** Canto útil de una capa (mm), con el diámetro φ de las barras. */
export function cantoUtil(capa, h, mat, phi = 16) {
  const rec = capa.cara === 'inf' ? mat.recInf : mat.recSup;
  return h * 1000 - rec - phi / 2 - (capa.dir === 'y' ? phi : 0);
}

export const ESQUEMAS = ['unica', 'caras', 'refuerzo', 'capas'];

/* separaciones de obra para las mallas de la losa (cm) */
const SEP_LOSA = [10, 15, 20, 25];

/**
 * Armadura de las cuatro capas con un esquema.
 * @param {object[]} nodosM  por nodo: {wa: Wood-Armer ELU, wq: Wood-Armer casi permanente, A: área tributaria,
 *                           h: canto en el nodo (m), si la losa tiene zonas de canto distinto}
 * @param {object} mat       {H, A: acero, amb, recInf, recSup, diametros}
 * @param {number} h         canto general (m)
 * @param {number} rhoCara   cuantía mínima por cara y dirección (tanto por uno)
 * @param {string} esquema   'unica', 'caras', 'refuerzo' o 'capas'
 * @returns {{esquema, base, mallas: {inf, sup}, AsMin, capas, ok}}  cada capa con su malla (base) y su refuerzo
 */
export function armarLosa(nodosM, mat, h, rhoCara, esquema = 'capas') {
  /* GT2-36: el canto útil se supone con Ø16; si se disponen barras mayores, se rehace con el
     mayor diámetro dispuesto (también para la capa de encima, en y) hasta que no crece. Antes
     la armadura y la fisura se quedaban con el canto de Ø16 aunque se pusieran Ø20 o Ø25 */
  let phiC = 16, R = null;
  for (let it = 0; it < 4; it++) {
    const P = necesidades(nodosM, mat, h, rhoCara, phiC);
    R = esquema === 'unica' || esquema === 'caras' ? armarConMallas(P, esquema)
      : esquema === 'refuerzo' ? armarConRefuerzoPorCara(P) : armarPorCapas(P);
    const phiMax = Math.max(0, ...(R.capas || []).flatMap(c => [c.base && c.base.phi, c.refuerzo && c.refuerzo.phi]).filter(x => x > 0));
    if (!(phiMax > phiC)) break;
    phiC = phiMax;
  }
  R.phiCanto = phiC;
  return R;
}

/* Lo que pide cada capa: armadura en cada nodo, la mayor, el momento casi
   permanente pésimo y una función que da la fisura con unas barras. */
function necesidades(nodosM, mat, h, rhoCara, phiC = 16) {
  const diam = (mat.diametros && mat.diametros.length ? mat.diametros : [12, 16, 20, 25]).slice().sort((a, b) => a - b);
  const AsMin = rhoCara * h * 1e6;                                     // mm²/m
  /* malla base: la cuantía mínima, igual en las cuatro capas */
  const base = elegirBarras(AsMin, { diametros: diam.filter(p => p <= 20), separaciones: SEP_LOSA, sMax: 25 })
    || { phi: diam[0], s: 20, As: areaPorMetro(diam[0], 20) };
  const wmax = mat.amb.wmax;
  const capas = CAPAS.map(capa => {
    const sgn = capa.cara === 'inf' ? 1 : -1;
    let peor = null, AsMax = 0, Mmax = 0, Mqp = 0, hqp = h, ok = true;
    const req = nodosM.map(nd => {
      const hn = nd.h || h;
      const AsMinN = Math.max(AsMin, hn > h + 1e-9 ? rhoCara * hn * 1e6 : 0);     // GT4-09 · GT4-11: también el mínimo general
      const M = sgn * nd.wa[capa.id];
      if (!(M > 0)) return AsMinN;
      const fl = armaduraFlexion(M, cantoUtil(capa, hn, mat, phiC), mat.H, mat.A);
      if (!fl.ok) { ok = false; return Infinity; }
      const As = Math.max(fl.As, AsMinN);
      if (As > AsMax) { AsMax = As; peor = nd; }
      if (M > Mmax) Mmax = M;
      return As;
    });
    nodosM.forEach(nd => { const m = sgn * nd.wq[capa.id]; if (m > Mqp) { Mqp = m; hqp = nd.h || h; } });
    /* GT4-09 · GT4-11 (Auditoría VI): lo exigido a la capa incluye la cuantía mínima, la general y
       la de las zonas más gruesas aunque allí no haya flexión (antes solo contaba donde M > 0 y
       una malla por debajo del mínimo, o ninguna, pasaba si la flexión era ínfima) */
    const AsMinZonas = Math.max(AsMin, ...req.filter(Number.isFinite));
    if (AsMinZonas > AsMax) { AsMax = AsMinZonas; if (!peor) peor = nodosM[req.indexOf(AsMinZonas)] || null; }
    const d0 = cantoUtil(capa, hqp, mat, phiC);
    /* abertura de fisura con barras φ cada s (o una mezcla de As total con la barra mayor) */
    const fisura = (phiEq, As) => {
      if (!(Mqp > 0)) return 0;
      const sEq = areaBarra(phiEq) * 100 / As;
      const c = (capa.cara === 'inf' ? mat.recInf : mat.recSup) + (capa.dir === 'y' ? phiEq : 0);
      return aberturaFisura(Mqp, hqp * 1000, d0, c, phiEq, sEq, mat.H).wk;
    };
    return { ...capa, req, AsMax, Mmax, Mqp, hqp, peor, okFlexion: ok, fisura };
  });
  return { diam, AsMin, base, wmax, capas, nodosM };
}

/* Área de los nodos donde la capa necesita más que As. */
const areaPorEncima = (P, c, As) => c.req.reduce((t, v, k) => t + (v > As + 1e-6 ? P.nodosM[k].A : 0), 0);

/* 'unica' y 'caras': mallas sin refuerzos, iguales en x y en y */
function armarConMallas(P, esquema) {
  const grupos = esquema === 'unica' ? [['inf', 'sup']] : [['inf'], ['sup']];
  const mallas = {};
  let ok = true;
  for (const caras of grupos) {
    const cs = P.capas.filter(c => caras.includes(c.cara));
    const AsNec = Math.max(P.AsMin, ...cs.map(c => c.AsMax));
    const m = isFinite(AsNec) && cs.every(c => c.okFlexion)
      ? elegirBarras(AsNec, { diametros: P.diam, separaciones: SEP_LOSA, sMax: 25, fisura: (phi, s) => cs.every(c => c.fisura(phi, areaPorMetro(phi, s)) <= P.wmax + 1e-9) })
      : null;
    if (!m) ok = false;
    caras.forEach(cara => { mallas[cara] = m; });
  }
  if (!ok) return { esquema, ok: false, base: P.base, mallas, AsMin: P.AsMin, capas: P.capas.map(c => ({ ...c, base: null, ok: false, AsTotal: 0 })) };
  const capas = P.capas.map(c => {
    const m = mallas[c.cara], wk = c.fisura(m.phi, m.As);
    return { ...c, base: m, refuerzo: null, Arefuerzo: 0, AsTotal: m.As, wk,
             ok: c.okFlexion && m.As >= c.AsMax - 1e-6 && wk <= P.wmax + 1e-9 };
  });
  /* la base de referencia (cortante, mapas): la menor de las mallas */
  const base = [mallas.inf, mallas.sup].reduce((a, b) => (b.As < a.As ? b : a));
  return { esquema, base, mallas, AsMin: P.AsMin, capas, ok: capas.every(c => c.ok) };
}

/* 'refuerzo': la base mínima y, en cada cara, un mismo refuerzo en x y en y */
function armarConRefuerzoPorCara(P) {
  const { base } = P;
  const mallas = { inf: base, sup: base };
  const refuerzos = {};
  let ok = true;
  for (const cara of ['inf', 'sup']) {
    const cs = P.capas.filter(c => c.cara === cara);
    const necesita = cs.some(c => c.AsMax > base.As + 1e-6 || c.fisura(base.phi, base.As) > P.wmax);
    if (!necesita) { refuerzos[cara] = null; continue; }
    const opciones = P.diam.flatMap(phi => [base.s, base.s / 2].map(s => ({ phi, s, As: areaPorMetro(phi, s) })))
      .sort((p, q) => p.As - q.As);
    const vale = r => cs.every(c => c.okFlexion && base.As + r.As >= c.AsMax - 1e-6
      && c.fisura(Math.max(base.phi, r.phi), base.As + r.As) <= P.wmax + 1e-9);
    const r = opciones.find(vale);
    if (!r) ok = false;
    refuerzos[cara] = r || opciones[opciones.length - 1];
  }
  const capas = P.capas.map(c => {
    /* cada capa lleva el refuerzo de su cara solo si lo necesita */
    const rc = refuerzos[c.cara];
    const lo = rc && (c.AsMax > base.As + 1e-6 || c.fisura(base.phi, base.As) > P.wmax) ? rc : null;
    const As = base.As + (lo ? lo.As : 0), wk = c.fisura(Math.max(base.phi, lo ? lo.phi : 0), As);
    return { ...c, base, refuerzo: lo, Arefuerzo: lo ? areaPorEncima(P, c, base.As) : 0, AsTotal: As, wk,
             ok: c.okFlexion && As >= c.AsMax - 1e-6 && wk <= P.wmax + 1e-9 };
  });
  return { esquema: 'refuerzo', base, mallas, refuerzos, AsMin: P.AsMin, capas, ok: ok && capas.every(c => c.ok) };
}

/* 'capas': la base y el refuerzo más ligero de cada capa (el armado más ajustado) */
function armarPorCapas(P) {
  const { base, diam, wmax } = P;
  const capas = P.capas.map(c => {
    let refuerzo = null, falla = false;
    if (c.AsMax > base.As || c.fisura(base.phi, base.As) > wmax) {
      /* intercalado a la separación de la base o a la mitad (dos barras por hueco):
         gana el de menos acero que cubre la flexión y la fisura */
      const opciones = diam.flatMap(phi => [base.s, base.s / 2].map(s => ({ phi, s, As: areaPorMetro(phi, s) })))
        .sort((p, q) => p.As - q.As);
      refuerzo = opciones.find(r => base.As + r.As >= c.AsMax && c.fisura(Math.max(base.phi, r.phi), base.As + r.As) <= wmax) || null;
      falla = !refuerzo;
      if (!refuerzo) refuerzo = opciones[opciones.length - 1];
    }
    const As = base.As + (refuerzo ? refuerzo.As : 0), wk = c.fisura(Math.max(base.phi, refuerzo ? refuerzo.phi : 0), As);
    return { ...c, base, refuerzo, Arefuerzo: refuerzo ? areaPorEncima(P, c, base.As) : 0, AsTotal: As, wk,
             ok: c.okFlexion && !falla && wk <= wmax + 1e-9 };
  });
  return { esquema: 'capas', base, mallas: { inf: base, sup: base }, AsMin: P.AsMin, capas, ok: capas.every(c => c.ok) };
}

/* ---------- punzonamiento ---------- */
/** Perímetro de control a la distancia a de un pilar bx × by, como polígono. */
function perimetroControl(p, a, n = 16) {
  const hx = p.bx / 2, hy = p.by / 2, pts = [];
  const esquinas = [[hx, hy, 0], [-hx, hy, Math.PI / 2], [-hx, -hy, Math.PI], [hx, -hy, 3 * Math.PI / 2]];
  for (const [cx, cy, t0] of esquinas) {
    for (let k = 0; k <= n; k++) {
      const t = t0 + (Math.PI / 2) * k / n;
      pts.push([p.x + cx + a * Math.cos(t), p.y + cy + a * Math.sin(t)]);
    }
  }
  return pts;
}

const dentroRedondeado = (p, a, x, y) => {
  const dx = Math.max(Math.abs(x - p.x) - p.bx / 2, 0), dy = Math.max(Math.abs(y - p.y) - p.by / 2, 0);
  return dx * dx + dy * dy <= a * a + 1e-12;
};

/* k de la tabla 6.1 por la relación de lados c1/c2 */
const kTabla61 = r => (r <= 0.5 ? 0.45 : r <= 1 ? 0.45 + 0.15 * (r - 0.5) / 0.5 : r <= 2 ? 0.6 + 0.1 * (r - 1)
  : r <= 3 ? 0.7 + 0.1 * (r - 2) : 0.8);
/* W1 del perímetro de control básico de un pilar rectangular, con c1 paralelo a la excentricidad (6.41) */
const W1rect = (c1, c2, d) => c1 * c1 / 2 + c1 * c2 + 4 * c2 * d + 16 * d * d + 2 * Math.PI * d * c1;

/**
 * Punzonamiento de un pilar en una losa de cimentación (EC2 6.4.4(2)).
 * @param {object} o
 *   p          pilar {x, y, bx, by}
 *   VEd        axil de cálculo del pilar (kN)
 *   M          {x, y} momentos de cálculo del pilar (kN·m), para β de 6.4.3(3)
 *   presion    (x, y) → presión de cálculo del terreno bajo la losa (kPa)
 *   pesoLosa   peso propio de cálculo de la losa (kPa), que no punzona
 *   dentro     (x, y) → ¿punto de la losa?
 *   d          canto útil medio (m)
 *   h          canto de la losa en el pilar (m), para la longitud de los cercos
 *   rho        cuantía de la armadura de la cara traccionada en la zona (tanto por uno)
 *   H          hormigón {fck, fcd}
 *   phiCerco   diámetro de los cercos si hacen falta (mm); fyk su límite elástico (MPa)
 *   cargaSup   (x, y) → otras cargas de cálculo sobre la losa (kPa), opcional: las que caen
 *              dentro del perímetro bajan en vez de descontarse (ruedas vecinas, la repartida
 *              del tráfico)
 *   betaInterior  β de un apoyo interior sin momentos (1,15 por defecto; 1 para una carga centrada)
 */
export function punzonamiento(o) {
  const { p, VEd, presion, pesoLosa, dentro, d, H } = o;
  const rho = Math.min(o.rho, 0.02);
  const k = Math.min(1 + Math.sqrt(0.2 / d), 2);                       // d en m → √(200/d mm)
  const vmin = 0.075 / GAMMA_C * k ** 1.5 * Math.sqrt(H.fck);          // MPa, anejo nacional español
  const CRd = 0.18 / GAMMA_C;
  const vbase = Math.max(CRd * k * Math.pow(100 * rho * H.fck, 1 / 3), vmin);
  /* reparto de presiones alrededor del pilar, muestreado hasta la distancia R */
  const paso = Math.max(d / 10, 0.02);
  const muestrear = R => {
    const out = [];
    for (let x = p.x - p.bx / 2 - R + paso / 2; x < p.x + p.bx / 2 + R; x += paso) {
      for (let y = p.y - p.by / 2 - R + paso / 2; y < p.y + p.by / 2 + R; y += paso) {
        if (!dentro(x, y)) continue;
        out.push({ x, y, q: (presion(x, y) - pesoLosa - (o.cargaSup ? o.cargaSup(x, y) : 0)) * paso * paso });
      }
    }
    return out;
  };
  const R = 2 * d;
  let muestras = muestrear(R);
  /* posición: perímetro a 2d que se sale de la losa */
  const per = (a) => {
    const pts = perimetroControl(p, a);
    let u = 0, fuera = 0;
    for (let i = 0; i < pts.length; i++) {                             // cerrado: el último vuelve al primero
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (dentro((x1 + x2) / 2, (y1 + y2) / 2)) u += L; else fuera += L;
    }
    return { u, fuera };
  };
  const p2d = per(R);
  const fracFuera = p2d.fuera / (p2d.u + p2d.fuera);
  /* pegado a un borde se sale casi la mitad del perímetro; en una esquina, en torno al 70 % */
  const posicion = fracFuera < 0.02 ? 'interior' : fracFuera < 0.6 ? 'borde' : 'esquina';
  /* β: en pilares interiores con momentos, 6.4.3(3) en cada dirección; si no, los valores de 6.4.3(6) */
  const Mx = o.M ? Math.abs(+o.M.x || 0) : 0, My = o.M ? Math.abs(+o.M.y || 0) : 0;
  let beta = posicion === 'interior' ? (o.betaInterior ?? 1.15) : posicion === 'borde' ? 1.4 : 1.5, betaMomentos = false;
  if (posicion === 'interior' && (Mx > 0 || My > 0) && VEd > 0) {
    const u1 = p2d.u;
    const tx = kTabla61(p.bx / p.by) * (Mx / VEd) * u1 / W1rect(p.bx, p.by, d);
    const ty = kTabla61(p.by / p.bx) * (My / VEd) * u1 / W1rect(p.by, p.bx, d);
    beta = 1 + Math.sqrt(tx * tx + ty * ty);
    betaMomentos = true;
  }
  /* GT4-10 (Auditoría VI): con momento y sin cortante (o casi) el pilar sigue transmitiendo el
     momento por tensiones tangenciales: k·M/(W1·d) en u1, que es el límite de β·VEd/(u1·d) cuando
     VEd → 0. Antes, con VEd = 0, la tensión salía 0 y cumplía cualquier momento. */
  let vMom = 0;
  if (posicion === 'interior' && (Mx > 0 || My > 0) && !(VEd > 0)) {
    const mx = kTabla61(p.bx / p.by) * Mx / W1rect(p.bx, p.by, d), my = kTabla61(p.by / p.bx) * My / W1rect(p.by, p.bx, d);
    vMom = Math.hypot(mx, my) / d / 1000;                               // MPa en u1
    betaMomentos = true;
  }
  const u1M = vMom > 0 ? per(R).u : 0;
  const tension = (V, u) => beta * V / (u * d) / 1000 + (vMom > 0 ? vMom * u1M / u : 0);
  /* la reacción del terreno que se descuenta dentro de la distancia a */
  const Vred = (a) => {
    let dV = 0;
    for (const s of muestras) if (dentroRedondeado(p, a, s.x, s.y)) dV += s.q;
    /* GT3-05 (Auditoría VI): con signo. Si dentro del perímetro hay más carga hacia abajo (peso,
       carga superior) que reacción del terreno, dV < 0 y el cortante sube; antes se tomaba 0 */
    return { dV, V: Math.max(VEd - dV, 0) };
  };
  /* el perímetro pésimo entre la cara y 2d */
  let peor = null;
  for (let i = 1; i <= 40; i++) {
    const a = R * i / 40;
    const { u } = per(a);
    if (!(u > 0)) continue;
    const { dV, V } = Vred(a);
    const vEd = tension(V, u);                                         // MPa
    const vRd = vbase * 2 * d / a;
    const r = vEd > 0 ? vRd / vEd : Infinity;
    if (!peor || r < peor.r) peor = { a, u, dV, Vred: V, vEd, vRd, r };
  }
  /* en la cara del pilar: biela comprimida, vRd,max = 0,4·ν·fcd */
  const u0 = per(0.0001).u || 2 * (p.bx + p.by);
  const nuC = 0.6 * (1 - H.fck / 250);
  const vEd0 = tension(VEd, u0), vRdMax = 0.4 * nuC * H.fcd;
  const sinArmadura = !peor || peor.vEd <= peor.vRd + 1e-9;
  const caraOk = vEd0 <= vRdMax + 1e-9;

  /* armadura de punzonamiento (6.4.5): en el perímetro básico u1 a 2d,
     vRd,cs = 0,75·vRd,c + 1,5·(d/sr)·Asw·fywd,ef/(u1·d) ≥ vEd; se extiende hasta
     1,5d antes del perímetro u_out en el que ya no hace falta (6.54) */
  let armadura = null;
  if (!sinArmadura && caraOk) {
    const dmm = d * 1000, fyk = +o.fyk || 500;
    const fywdef = Math.min(250 + 0.25 * dmm, fyk / GAMMA_S);
    const u1 = per(R).u, V1 = Vred(R).V, vEd1 = tension(V1, u1);
    const sr = 0.75 * d;
    const Asw = Math.max((vEd1 - 0.75 * vbase) * u1 * 1000 * dmm / (1.5 * (d / sr) * fywdef), 0);   // mm² por perímetro
    /* ramas: las que pide Asw, sin pasar de 1,5d de separación en el primer perímetro (9.4.3) */
    const phi = +o.phiCerco || 10, Ab = areaBarra(phi);
    /* GT2-31: también las ramas que pide la cuantía mínima de 9.11 (Asw,min·1,5/(sr·st) ≥
       0,08·√fck/fyk, con st = u1/ramas); antes se calculaba y no se exigía */
    const ramasMin = Math.ceil(0.08 * Math.sqrt(H.fck) / fyk * (sr * 1000) * (u1 * 1000) / (1.5 * Ab) - 1e-9);
    const ramas = Math.max(Math.ceil(Asw / Ab), Math.ceil(u1 / (1.5 * d)), 4, ramasMin);
    const AbMin = 0.08 * Math.sqrt(H.fck) / fyk * (sr * 1000) * (u1 * 1000 / ramas) / 1.5;   // 9.11, α = 90°
    /* u_out: la distancia a la que el hormigón solo ya basta */
    muestras = muestrear(8 * d);
    let aOut = null;
    for (let i = 0; i <= 120; i++) {
      const a = R + 6 * d * i / 120, { u } = per(a);
      if (!(u > 0)) continue;
      if (tension(Vred(a).V, u) <= vbase + 1e-9) { aOut = a; break; }
    }
    if (aOut === null) aOut = 8 * d;
    const aIni = 0.5 * d, aFin = Math.max(aOut - 1.5 * d, aIni);
    /* el último perímetro, a no menos de u_out − 1,5d; dos como mínimo (9.4.3) */
    const perimetros = Math.max(Math.ceil((aFin - aIni) / sr - 1e-9) + 1, 2);
    const Lrama = Math.max((+o.h || d + 0.08) - 0.08, d) + 0.2;                        // con sus anclajes
    armadura = { phi, ramas, perimetros, sr, aIni, aFin, aUlt: aIni + (perimetros - 1) * sr, aOut, Asw, u1, vEd1, fywdef,
                 vRdcs: 0.75 * vbase + 1.5 * (d / sr) * ramas * Ab * fywdef / (u1 * 1000 * dmm),
                 minimoOk: Ab >= AbMin * (1 - 1e-9),
                 /* GT2-46: con cercos, vEd en u1 no puede pasar de 1,5·vRd,c (kmax del anejo nacional):
                    por encima, los cercos no bastan y hace falta más canto */
                 vRdMaxCercos: 1.5 * vbase, maxOk: vEd1 <= 1.5 * vbase + 1e-9,
                 kg: perimetros * ramas * Lrama * Ab * 1e-6 * 7850 };
  }
  return { posicion, beta, betaMomentos, d, rho, k, vmin, vbase, ...peor, u0, vEd0, vRdMax, armadura,
           ok: (sinArmadura || (!!armadura && armadura.minimoOk && armadura.maxOk)) && caraOk, sinArmadura };
}
