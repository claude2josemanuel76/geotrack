/* ============================================================
   HINCA Suite · Losas · Armado y punzonamiento
   ------------------------------------------------------------
   · Momentos de cálculo de Wood-Armer: de mx, my y mxy salen los
     momentos que tiene que resistir la armadura en x y en y, en la
     cara inferior y en la superior, sin dejar ninguna dirección
     sin cubrir.
   · Armadura: una malla base en las dos caras y direcciones con la
     cuantía mínima, y refuerzos intercalados donde no basta.
   · Punzonamiento en cada pilar, UNE-EN 1992-1-1 6.4.4 para losas
     de cimentación: se descuenta la reacción del terreno dentro
     del perímetro de control y se busca el perímetro pésimo entre
     la cara del pilar y 2d.
   ============================================================ */
import { armaduraFlexion, elegirBarras, aberturaFisura } from '../muro/seccion.js';
import { areaPorMetro, areaBarra, GAMMA_C } from '../muro/materiales.js';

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

/**
 * Armadura de las cuatro capas.
 * @param {object[]} nodosM  por nodo: {wa: Wood-Armer ELU, wq: Wood-Armer casi permanente, A: área tributaria}
 * @param {object} mat       {H, A: acero, amb, recInf, recSup, diametros}
 * @param {number} h         canto (m)
 * @param {number} rhoCara   cuantía mínima por cara y dirección (tanto por uno)
 */
export function armarLosa(nodosM, mat, h, rhoCara) {
  const diam = (mat.diametros && mat.diametros.length ? mat.diametros : [12, 16, 20, 25]).slice().sort((a, b) => a - b);
  const AsMin = rhoCara * h * 1e6;                                     // mm²/m
  /* malla base: la cuantía mínima, igual en las cuatro capas */
  const base = elegirBarras(AsMin, { diametros: diam.filter(p => p <= 20), sMax: 25 })
    || { phi: diam[0], s: 20, As: areaPorMetro(diam[0], 20) };
  const wmax = mat.amb.wmax;
  const capas = CAPAS.map(capa => {
    const sgn = capa.cara === 'inf' ? 1 : -1;
    let peor = null, AsMax = 0, Mmax = 0, Mqp = 0, Arefuerzo = 0, ok = true;
    const req = nodosM.map(nd => {
      const M = sgn * nd.wa[capa.id];                                    // ≥ 0
      if (!(M > 0)) return 0;
      const d = cantoUtil(capa, h, mat);
      const fl = armaduraFlexion(M, d, mat.H, mat.A);
      if (!fl.ok) { ok = false; return Infinity; }
      if (fl.As > AsMax) { AsMax = fl.As; peor = nd; }
      if (M > Mmax) Mmax = M;
      return fl.As;
    });
    nodosM.forEach(nd => { const m = sgn * nd.wq[capa.id]; if (m > Mqp) Mqp = m; });
    req.forEach((As, k) => { if (As > base.As) Arefuerzo += nodosM[k].A; });
    /* refuerzo intercalado con la base, a su misma separación: el total
       tiene que cubrir la flexión y limitar la fisura con el momento casi
       permanente de la zona */
    let refuerzo = null, wk = 0;
    const d0 = cantoUtil(capa, h, mat);
    const fisura = (As) => {
      if (!(Mqp > 0)) return 0;
      const phiEq = Math.max(base.phi, refuerzo ? refuerzo.phi : 0);
      const sEq = areaBarra(phiEq) * 100 / As;
      const c = (capa.cara === 'inf' ? mat.recInf : mat.recSup) + (capa.dir === 'y' ? phiEq : 0);
      return aberturaFisura(Mqp, h * 1000, d0, c, phiEq, sEq, mat.H).wk;
    };
    if (AsMax > base.As || fisura(base.As) > wmax) {
      /* intercalado a la separación de la base o a la mitad (dos barras por hueco):
         gana el de menos acero que cubre la flexión y la fisura */
      const opciones = diam.flatMap(phi => [base.s, base.s / 2].map(s => ({ phi, s, As: areaPorMetro(phi, s) })))
        .sort((p, q) => p.As - q.As);
      let elegido = null;
      for (const r of opciones) {
        refuerzo = r;
        if (base.As + r.As >= AsMax && fisura(base.As + r.As) <= wmax) { elegido = r; break; }
      }
      refuerzo = elegido || opciones[opciones.length - 1];
      if (!elegido) ok = false;
    }
    wk = fisura(base.As + (refuerzo ? refuerzo.As : 0));
    return { ...capa, req, AsMax, Mmax, Mqp, refuerzo, Arefuerzo, wk, ok: ok && wk <= wmax + 1e-9,
             AsTotal: base.As + (refuerzo ? refuerzo.As : 0), peor };
  });
  return { base, AsMin, capas, ok: capas.every(c => c.ok) };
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

/**
 * Punzonamiento de un pilar en una losa de cimentación (EC2 6.4.4(2)).
 * @param {object} o
 *   p          pilar {x, y, bx, by}
 *   VEd        axil de cálculo del pilar (kN)
 *   presion    (x, y) → presión de cálculo del terreno bajo la losa (kPa)
 *   pesoLosa   peso propio de cálculo de la losa (kPa), que no punzona
 *   dentro     (x, y) → ¿punto de la losa?
 *   d          canto útil medio (m)
 *   rho        cuantía de la armadura superior en la zona (tanto por uno)
 *   H          hormigón {fck, fcd}
 */
export function punzonamiento(o) {
  const { p, VEd, presion, pesoLosa, dentro, d, H } = o;
  const rho = Math.min(o.rho, 0.02);
  const k = Math.min(1 + Math.sqrt(0.2 / d), 2);                       // d en m → √(200/d mm)
  const vmin = 0.075 / GAMMA_C * k ** 1.5 * Math.sqrt(H.fck);          // MPa, anejo nacional español
  const CRd = 0.18 / GAMMA_C;
  const vbase = Math.max(CRd * k * Math.pow(100 * rho * H.fck, 1 / 3), vmin);
  /* reparto de presiones dentro de 2d, muestreado una vez */
  const R = 2 * d, paso = Math.max(d / 10, 0.02);
  const muestras = [];
  for (let x = p.x - p.bx / 2 - R + paso / 2; x < p.x + p.bx / 2 + R; x += paso) {
    for (let y = p.y - p.by / 2 - R + paso / 2; y < p.y + p.by / 2 + R; y += paso) {
      if (!dentro(x, y)) continue;
      muestras.push({ x, y, q: (presion(x, y) - pesoLosa) * paso * paso });
    }
  }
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
  const beta = posicion === 'interior' ? 1.15 : posicion === 'borde' ? 1.4 : 1.5;
  /* el perímetro pésimo entre la cara y 2d */
  let peor = null;
  for (let i = 1; i <= 40; i++) {
    const a = R * i / 40;
    const { u } = per(a);
    if (!(u > 0)) continue;
    let dV = 0;
    for (const s of muestras) if (dentroRedondeado(p, a, s.x, s.y)) dV += s.q;
    const Vred = Math.max(VEd - Math.max(dV, 0), 0);
    const vEd = beta * Vred / (u * d) / 1000;                          // MPa
    const vRd = vbase * 2 * d / a;
    const r = vEd > 0 ? vRd / vEd : Infinity;
    if (!peor || r < peor.r) peor = { a, u, dV, Vred, vEd, vRd, r };
  }
  /* en la cara del pilar: biela comprimida, vRd,max = 0,4·ν·fcd */
  const u0 = per(0.0001).u || 2 * (p.bx + p.by);
  const nuC = 0.6 * (1 - H.fck / 250);
  const vEd0 = beta * VEd / (u0 * d) / 1000, vRdMax = 0.4 * nuC * H.fcd;
  return { posicion, beta, d, rho, k, vmin, ...peor, u0, vEd0, vRdMax,
           ok: (!peor || peor.vEd <= peor.vRd + 1e-9) && vEd0 <= vRdMax + 1e-9 };
}
