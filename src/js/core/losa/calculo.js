/* ============================================================
   HINCA Suite · Losas · Cálculo completo
   ------------------------------------------------------------
   1 · Malla, canto de cada elemento y parámetros del terreno.
   2 · Cargas por grupos: los pilares reparten en su sección su
       axil y sus momentos (con el del cortante por el semicanto);
       el agua por encima de la cara inferior empuja hacia arriba.
       Pilotes como muelles y muros con altura como vigas que
       rigidizan la losa. Tres combinaciones, cada una resuelta
       aparte (con el terreno sin tracciones no vale superponer):
       ELU para el armado y el punzonamiento; característica para
       tensiones, asientos, despegue y pilotes; casi permanente
       para la fisuración y la consolidación.
   3 · Comprobaciones, plano de armado y mediciones.
   ============================================================ */
import { hormigon, acero, ambiente, cuantiasMinimas } from '../muro/materiales.js';
import { cortanteSinArmadura } from '../muro/seccion.js';
import { ARMADO_CTE } from '../muro/calculo.js';
import { generarMalla, dentroDeLosa, areaLosa, cajaLosa, poligonoDe } from './malla.js';
import { calcularPlaca, localizar, esfuerzosEn } from './placa.js';
import { parametrosDelPerfil, balastoDePlaca, categoriaExplanada, EXPLANADAS, estratoA,
         hundimientoLosa, GW } from './subsuelo.js';
import { woodArmer, armarLosa, punzonamiento, cantoUtil, CAPAS } from './armado.js';
import { consolidacion } from './consolidacion.js';
import { planoArmado } from './plano.js';

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : '∞');
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '∞');
const f0 = x => (isFinite(x) ? String(Math.round(x)) : '∞');
const rad = g => g * Math.PI / 180;

/** Lo que se exige y los coeficientes de las acciones. */
export function exigenciasLosa(n = {}) {
  const A = ARMADO_CTE[n.armado] || ARMADO_CTE.cte;
  return { gG: A.gG, gQ: A.gQ, armado: A.nom, sadm: +n.sadm || 200, psi2: n.psi2 != null ? +n.psi2 : 0.3,
           distorsion: +n.distorsion || 500, asiento: +n.asiento || 50, picos: n.picos === 'pico' ? 'pico' : 'cara' };
}

const solape = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
const enRect = (r, x, y) => x > Math.min(r.x0, r.x1) && x < Math.max(r.x0, r.x1) && y > Math.min(r.y0, r.y1) && y < Math.max(r.y0, r.y1);

/** Canto en un punto de la planta: el de la última zona que lo contiene, o el general. */
export function cantoEn(geom, x, y) {
  let h = +geom.h;
  for (const z of geom.zonas || []) if (enRect(z, x, y)) h = +z.h;
  return h;
}

/** Fuerzas de un pilar en un grupo: axil y momentos, con el del cortante por el semicanto. */
export function fuerzasPilar(p, grupo, h) {
  return { P: +p[grupo] || 0,
           Mx: (+p['Mx' + grupo] || 0) + (+p['Hx' + grupo] || 0) * h / 2,
           My: (+p['My' + grupo] || 0) + (+p['Hy' + grupo] || 0) * h / 2 };
}

/**
 * Cargas de un grupo ('G' o 'Q') en la malla: uniformes por elemento y puntuales.
 * @param {Float64Array|null} pesoEl  peso propio de cada elemento (kPa), solo en G
 */
export function cargasDeGrupo(m, malla, grupo, pesoEl = null) {
  const c = m.cargas;
  const uni = +((c.uniforme || {})[grupo]) || 0;
  const qe = Float64Array.from(malla.elementos.map((e, ie) => uni + (pesoEl ? pesoEl[ie] : 0)));
  for (const z of c.zonas || []) {
    const v = +z[grupo] || 0;
    if (!v) continue;
    malla.elementos.forEach((e, ie) => {
      const ox = solape(e.x0, e.x0 + e.a, Math.min(z.x0, z.x1), Math.max(z.x0, z.x1));
      const oy = solape(e.y0, e.y0 + e.b, Math.min(z.y0, z.y1), Math.max(z.y0, z.y1));
      if (ox > 0 && oy > 0) qe[ie] += v * ox * oy / (e.a * e.b);
    });
  }
  const puntos = [];
  let fuera = 0;
  /* el pilar reparte en su sección el axil y, linealmente, los momentos */
  for (const p of c.pilares || []) {
    const F = fuerzasPilar(p, grupo, cantoEn(m.geom, p.x, p.y));
    if (!F.P && !F.Mx && !F.My) continue;
    const n = 6, pts = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      pts.push({ x: p.x - p.bx / 2 + (i + 0.5) * p.bx / n, y: p.y - p.by / 2 + (j + 0.5) * p.by / n });
    }
    const Sxx = pts.reduce((t, q) => t + (q.x - p.x) ** 2, 0), Syy = pts.reduce((t, q) => t + (q.y - p.y) ** 2, 0);
    for (const q of pts) {
      const v = F.P / (n * n) + (Sxx > 0 ? F.Mx * (q.x - p.x) / Sxx : 0) + (Syy > 0 ? F.My * (q.y - p.y) / Syy : 0);
      if (dentroDeLosa(m.geom, q.x, q.y)) puntos.push({ x: q.x, y: q.y, P: v }); else fuera += v;
    }
  }
  for (const l of c.lineas || []) {
    const v = +l[grupo] || 0;
    if (!v) continue;
    const L = Math.hypot(l.x1 - l.x0, l.y1 - l.y0), ns = Math.max(2, Math.ceil(L / 0.1));
    for (let k = 0; k < ns; k++) {
      const t = (k + 0.5) / ns, x = l.x0 + t * (l.x1 - l.x0), y = l.y0 + t * (l.y1 - l.y0);
      if (dentroDeLosa(m.geom, x, y)) puntos.push({ x, y, P: v * L / ns }); else fuera += v * L / ns;
    }
  }
  let total = puntos.reduce((s, p) => s + p.P, 0);
  malla.elementos.forEach((e, ie) => { total += qe[ie] * e.a * e.b * (e.frac ?? 1); });
  return { qe, puntos, total, fuera };
}

/* Campos en los nodos (promedio de los elementos que concurren) y en el
   centro de cada elemento. */
export function campos(malla, sol) {
  const nn = malla.nodos.length, ne = malla.elementos.length;
  const claves = ['w', 'mx', 'my', 'mxy', 'p', 'qx', 'qy'];
  const nodo = Object.fromEntries(claves.map(k => [k, new Float64Array(nn)]));
  const cuenta = new Float64Array(nn);
  const centro = Object.fromEntries(claves.map(k => [k, new Float64Array(ne)]));
  const ESQ = [[0, 0], [1, 0], [1, 1], [0, 1]];
  malla.elementos.forEach((e, ie) => {
    ESQ.forEach(([xi, eta], k) => {
      const r = esfuerzosEn(malla, sol, ie, xi, eta);
      const nd = e.n[k];
      claves.forEach(c => { nodo[c][nd] += r[c]; });
      cuenta[nd]++;
    });
    const r = esfuerzosEn(malla, sol, ie, 0.5, 0.5);
    claves.forEach(c => { centro[c][ie] = r[c]; });
  });
  for (let i = 0; i < nn; i++) claves.forEach(c => { nodo[c][i] /= cuenta[i] || 1; });
  /* donde la losa se ha despegado no hay presión */
  if (sol.apoyaGP) {
    for (let i = 0; i < nn; i++) if (nodo.w[i] <= 0) nodo.p[i] = 0;
    for (let ie = 0; ie < ne; ie++) if (centro.w[ie] <= 0) centro.p[ie] = 0;
  }
  return { nodo, centro };
}

const extremos = (arr, nodos) => {
  let iMax = 0, iMin = 0;
  for (let i = 1; i < arr.length; i++) { if (arr[i] > arr[iMax]) iMax = i; if (arr[i] < arr[iMin]) iMin = i; }
  return { max: arr[iMax], min: arr[iMin], enMax: nodos[iMax], enMin: nodos[iMin] };
};

/* La distorsión angular pésima entre pilares vecinos (los que distan hasta 1,25
   veces el más cercano), con los asientos que se den. */
function distorsion(pil, w) {
  let dist = null;
  pil.forEach((a, i) => {
    const otros = pil.map((b, j) => ({ j, L: Math.hypot(b.x - a.x, b.y - a.y) })).filter(o => o.j !== i);
    if (!otros.length) return;
    const Lmin = Math.min(...otros.map(o => o.L));
    otros.filter(o => o.L <= 1.25 * Lmin + 1e-9).forEach(o => {
      const beta = Math.abs(w[i] - w[o.j]) / o.L;
      if (!dist || beta > dist.beta) dist = { beta, i, j: o.j, L: o.L };
    });
  });
  return dist;
}

/** Cálculo completo de la losa. */
export function calcularLosa(m) {
  const EX = exigenciasLosa(m.normativa);
  const g = m.geom, h = +g.h, D0 = +g.D, nf = +m.agua.nf;
  const avisos = [];
  const mat = {
    H: hormigon(m.material.hormigon), A: acero(m.material.acero), amb: ambiente(m.material.ambiente),
    recInf: +m.material.recInf || 50, recSup: +m.material.recSup || 35,
    diametros: m.material.diametros, peso: isFinite(+m.material.peso) && m.material.peso !== '' && m.material.peso !== null ? +m.material.peso : 25,
    nu: +m.material.nu || 0.2,
    phiPunz: +m.material.phiPunz || 10,
  };
  const S = m.subsuelo;
  const pilotes = (S.pilotes || []).filter(p => isFinite(+p.x) && isFinite(+p.y) && +p.K > 0)
    .map((p, i) => ({ i, x: +p.x, y: +p.y, D: +p.D || 0.6, K: +p.K, Radm: +p.Radm || 0 }));
  const malla = generarMalla(g, m.cargas, { pilotes });
  const A = areaLosa(g), caja = cajaLosa(g);
  const pil = m.cargas.pilares || [];

  /* canto, rigidez a flexión, peso propio y subpresión de cada elemento: una zona
     más gruesa tiene la cara inferior más honda, con la superior a la cota general */
  const hEl = Float64Array.from(malla.elementos.map(e => cantoEn(g, e.x0 + e.a / 2, e.y0 + e.b / 2)));
  const Del = hEl.map(he => mat.H.Ecm * 1000 * he ** 3 / (12 * (1 - mat.nu ** 2)));    // kN·m
  const D = mat.H.Ecm * 1000 * h ** 3 / (12 * (1 - mat.nu ** 2));
  const uEl = hEl.map(he => GW * Math.max(D0 + (he - h) - nf, 0));
  const hNodo = new Float64Array(malla.nodos.length).fill(Infinity);
  malla.elementos.forEach((e, ie) => e.n.forEach(nd => { hNodo[nd] = Math.min(hNodo[nd], hEl[ie]); }));
  let Amalla = 0, volumen = 0, U = 0;
  malla.elementos.forEach((e, ie) => {
    const ae = e.a * e.b * (e.frac ?? 1);
    Amalla += ae; volumen += ae * hEl[ie]; U += ae * uEl[ie];
  });
  if (poligonoDe(g) && Math.abs(Amalla - A) > 0.02 * A) {
    avisos.push(`La malla cubre ${f1(Amalla)} m² de los ${f1(A)} m² de la planta: con lados inclinados, una malla más fina `
      + 'se ajusta mejor al contorno.');
  }

  /* cargas por grupo; el agua, con las permanentes y su mismo coeficiente */
  const cG = cargasDeGrupo(m, malla, 'G', Float64Array.from(hEl, he => mat.peso * he));
  const cQ = cargasDeGrupo(m, malla, 'Q');
  cG.totalBruto = cG.total;
  if (U > 0) {
    malla.elementos.forEach((e, ie) => { cG.qe[ie] -= uEl[ie]; });
    cG.total -= U;
  }
  if (Math.abs(cG.fuera + cQ.fuera) > 0.5) avisos.push(`Hay ${f0(cG.fuera + cQ.fuera)} kN de cargas fuera de la losa: no se han tenido en cuenta.`);

  /* terreno */
  let sub;
  const Bx = caja.x1 - caja.x0, By = caja.y1 - caja.y0;
  if (S.modelo === 'c1c2') sub = { modelo: 'c1c2', C1: +S.C1, C2: +S.C2 || 0 };
  else if (S.modelo === 'balasto') sub = { modelo: 'balasto', C1: +S.k, C2: 0 };
  else if (S.modelo === 'placa') {
    /* ensayo de carga con placa: el balasto de la placa, llevado a la losa (CTE E.5) */
    const P = S.placa || {};
    const porCategoria = P.entrada === 'categoria';
    const Ev2 = porCategoria ? (EXPLANADAS.find(([c]) => c === P.categoria) || ['', 60])[1] : +P.Ev2 || null;
    const Ev1 = porCategoria ? Ev2 / 2.2 : +P.Ev1;
    const Ev = P.ciclo === 'Ev2' && Ev2 ? Ev2 : Ev1;
    const apoyo = estratoA(m.estratos, D0 + 0.01);
    const granular = P.terreno === 'granular' ? true : P.terreno === 'cohesivo' ? false : apoyo.dr !== 'coh';
    const k = balastoDePlaca({ Dp: +P.Dp || 300, Ev, granular, B: Bx, L: By });
    sub = { modelo: 'placa', C1: k.ksBL, C2: 0, ...k, Dp: +P.Dp || 300, Ev, Ev1, Ev2, ciclo: Ev === Ev2 ? 'Ev2' : 'Ev1',
            K: Ev1 && Ev2 ? Ev2 / Ev1 : null, categoria: Ev2 ? categoriaExplanada(Ev2) : null, porCategoria, granular,
            apoyo: apoyo.n };
    avisos.push('El balasto sale de un ensayo de placa pequeño frente a la losa: el CTE (E.5.9) recomienda contrastarlo '
      + 'con la deformabilidad del terreno en toda la zona de influencia, sobre todo si hay estratos blandos bajo el ensayado.');
  } else {
    const qCar = (cG.total + cQ.total) / A;
    sub = { modelo: 'perfil', ...parametrosDelPerfil({ q: qCar, Bx, By, D: D0, estratos: m.estratos, nf, m: +S.m }), qCar };
    if (sub.estimados.length) avisos.push(`Sin módulo de deformación en ${sub.estimados.join(', ')}: se ha estimado `
      + 'con el golpeo o la resistencia sin drenaje. Conviene tomarlo del estudio geotécnico.');
  }

  /* pilotes: un muelle en el nodo de su eje */
  const apoyos = [];
  pilotes.forEach(p => {
    let k = -1, dmin = Infinity;
    malla.nodos.forEach((nd, j) => { const d = Math.hypot(nd.x - p.x, nd.y - p.y); if (d < dmin) { dmin = d; k = j; } });
    if (k < 0 || dmin > 1e-3) { avisos.push(`El pilote ${p.i + 1} queda fuera de la losa: no se ha tenido en cuenta.`); return; }
    p.nodo = k; p.ap = apoyos.length;
    apoyos.push({ nodo: k, gdl: 0, k: p.K * 1000 });
  });

  /* muros con altura: vigas a lo largo de su línea */
  const vigas = [];
  (m.cargas.lineas || []).forEach((l, i) => {
    if (!(+l.hw > 0 && +l.t > 0)) return;
    const enX = Math.abs(l.y1 - l.y0) < 1e-6, enY = Math.abs(l.x1 - l.x0) < 1e-6;
    if (!enX && !enY) { avisos.push(`El muro M${i + 1} no es paralelo a los ejes: cuenta su carga, pero no su rigidez.`); return; }
    const a = enX ? Math.min(l.x0, l.x1) : Math.min(l.y0, l.y1), b = enX ? Math.max(l.x0, l.x1) : Math.max(l.y0, l.y1);
    const nodos = malla.nodos.map((nd, k) => ({ nd, k }))
      .filter(({ nd }) => (enX ? Math.abs(nd.y - l.y0) < 1e-6 && nd.x >= a - 1e-6 && nd.x <= b + 1e-6
                               : Math.abs(nd.x - l.x0) < 1e-6 && nd.y >= a - 1e-6 && nd.y <= b + 1e-6))
      .sort((p, q) => (enX ? p.nd.x - q.nd.x : p.nd.y - q.nd.y)).map(o => o.k);
    if (nodos.length >= 2) vigas.push({ nodos, giro: enX ? 1 : 2, EI: mat.H.Ecm * 1000 * +l.t * (+l.hw) ** 3 / 12, muro: i });
  });

  /* las tres combinaciones */
  const combinar = (fG, fQ) => {
    const qe = cG.qe.map((v, i) => fG * v + fQ * cQ.qe[i]);
    const puntos = [...cG.puntos.map(p => ({ ...p, P: fG * p.P })), ...cQ.puntos.map(p => ({ ...p, P: fQ * p.P }))];
    const sol = calcularPlaca(malla, { D: (e, ie) => Del[ie], nu: mat.nu, C1: sub.C1, C2: sub.C2, qElemento: (e, ie) => qe[ie],
      puntos, apoyos, vigas, sinTraccion: S.sinTraccion !== false, borde: S.borde !== false && sub.C2 > 0 });
    const total = fG * cG.total + fQ * cQ.total;
    return { fG, fQ, sol, total, campos: campos(malla, sol) };
  };
  const C = {
    ELU: combinar(EX.gG, EX.gQ),
    CAR: combinar(1, 1),
    CP: combinar(1, EX.psi2),
  };
  Object.values(C).forEach(c => { if (!c.sol.convergido) avisos.push('El reparto del terreno sin tracciones no ha terminado de estabilizarse.'); });

  /* --- capacidad portante: hundimiento de la losa como una cimentación B × L
     (CTE anejo F), con la excentricidad de la resultante de las cargas de
     servicio; en una planta que no es rectangular, el rectángulo de su misma
     superficie y proporción. Lo que toman los pilotes no carga el terreno. --- */
  let Px = 0, Py = 0, Pt = 0, Ax = 0, Ay = 0;
  for (const cg of [cG, cQ]) {
    cg.puntos.forEach(p => { Px += p.P * p.x; Py += p.P * p.y; Pt += p.P; });
    malla.elementos.forEach((e, ie) => {
      const F = cg.qe[ie] * e.a * e.b * (e.frac ?? 1);
      Px += F * (e.x0 + e.a / 2); Py += F * (e.y0 + e.b / 2); Pt += F;
    });
  }
  malla.elementos.forEach(e => { const ae = e.a * e.b * (e.frac ?? 1); Ax += ae * (e.x0 + e.a / 2); Ay += ae * (e.y0 + e.b / 2); });
  const fEq = Math.sqrt(A / (Bx * By));
  const Vterreno = C.CAR.total - (C.CAR.sol.reaccionApoyos || 0);
  const hund = hundimientoLosa({ estratos: m.estratos, D: D0, nf, B: Bx * fEq, L: By * fEq,
    eB: Pt > 0 ? Px / Pt - Ax / Amalla : 0, eL: Pt > 0 ? Py / Pt - Ay / Amalla : 0, V: Math.max(Vterreno, 1e-6) });
  /* la admisible: la del estudio, o con el ensayo de placa, la del asiento
     admitido (σ = ks·s) sin pasar de la de hundimiento con factor 3 */
  let sadm = EX.sadm, origenSadm = 'estudio';
  if (sub.modelo === 'placa') {
    sub.sadmAsiento = sub.ksBL * EX.asiento / 1000;
    sub.sadmHund = hund.qh / 3;
    sadm = Math.min(sub.sadmAsiento, sub.sadmHund);
    origenSadm = sub.sadmAsiento <= sub.sadmHund ? 'asiento' : 'hundimiento';
  }

  /* --- tensiones del terreno (característica) --- */
  const car = C.CAR.campos.nodo;
  const pE = extremos(car.p, malla.nodos), wE = extremos(car.w, malla.nodos);
  const pmed = Math.max(Vterreno, 0) / A;
  const presiones = { pmax: pE.max, enMax: pE.enMax, pmin: pE.min, pmed, sadm, origenSadm,
                      ok: pmed <= sadm + 1e-9 && pE.max <= 1.25 * sadm + 1e-9 };
  /* --- asientos y distorsión entre pilares (característica) --- */
  const wEn = (x, y, cmb = C.CAR) => {
    const r = localizar(malla, x, y);
    return r ? esfuerzosEn(malla, cmb.sol, r.ie, r.xi, r.eta).w : 0;
  };
  const dist = distorsion(pil, pil.map(p => wEn(p.x, p.y)));
  const asientos = { wmax: wE.max, enMax: wE.enMax, wmin: wE.min, dist,
                     ok: wE.max * 1000 <= EX.asiento + 1e-9 && (!dist || dist.beta <= 1 / EX.distorsion + 1e-12) };
  const despegue = { CAR: C.CAR.sol.despegue, ELU: C.ELU.sol.despegue };
  if (despegue.CAR > 0.005) avisos.push(`Con las cargas de servicio se despega el ${f1(100 * despegue.CAR)} % de la losa: `
    + 'el terreno no trabaja a tracción y en esa zona no apoya.');

  /* --- asiento a largo plazo por consolidación de las arcillas (casi permanente) --- */
  const cx = (caja.x0 + caja.x1) / 2, cy = (caja.y0 + caja.y1) / 2;
  const puntosCons = pil.map((p, i) => ({ x: p.x, y: p.y, nombre: 'P' + (i + 1), w: wEn(p.x, p.y, C.CP) }));
  if (dentroDeLosa(g, cx, cy)) puntosCons.push({ x: cx, y: cy, nombre: 'centro', w: wEn(cx, cy, C.CP) });
  const cons = consolidacion({ malla, presion: C.CP.campos.centro.p, estratos: m.estratos, nf, D: D0, puntos: puntosCons });
  if (cons) {
    cons.wmax = Math.max(...cons.puntos.map(q => q.wLp));
    cons.dist = distorsion(pil, cons.puntos.slice(0, pil.length).map(q => q.wLp));
    if (cons.superaSigmaP.length) avisos.push(`En ${cons.superaSigmaP.join(', ')} la carga supera la presión de preconsolidación: `
      + 'el CTE (F.1.2.4) pide para esa cimentación un estudio especializado. El asiento de consolidación es solo orientativo.');
  }

  /* --- momentos de cálculo en cada nodo; bajo pilares y pilotes, con el criterio
     elegido: el de la cara (EC2 5.3.2.2) o el de pico --- */
  const elu = C.ELU.campos.nodo, cp = C.CP.campos.nodo;
  const Atrib = new Float64Array(malla.nodos.length);
  malla.elementos.forEach(e => e.n.forEach(nd => { Atrib[nd] += e.a * e.b * (e.frac ?? 1) / 4; }));
  const nodosM = malla.nodos.map((nd, i) => ({
    ...nd, A: Atrib[i], h: isFinite(hNodo[i]) ? hNodo[i] : h,
    wa: woodArmer(elu.mx[i], elu.my[i], elu.mxy[i]),
    wq: woodArmer(cp.mx[i], cp.my[i], cp.mxy[i]),
  }));
  const huellas = [...pil.map((p, i) => ({ nombre: 'P' + (i + 1), x: p.x, y: p.y, bx: p.bx, by: p.by })),
                   ...pilotes.filter(p => p.nodo !== undefined).map(p => ({ nombre: 'Pt' + (p.i + 1), x: p.x, y: p.y, bx: 0.886 * p.D, by: 0.886 * p.D }))];
  const picos = [];
  if (EX.picos === 'cara') {
    huellas.forEach(hu => {
      const dentroH = [], bordeH = [];
      nodosM.forEach((nd, k) => {
        const dx = Math.abs(nd.x - hu.x), dy = Math.abs(nd.y - hu.y);
        if (dx < hu.bx / 2 - 1e-6 && dy < hu.by / 2 - 1e-6) dentroH.push(k);
        else if (dx <= hu.bx / 2 + 1e-6 && dy <= hu.by / 2 + 1e-6) bordeH.push(k);
      });
      if (!dentroH.length || !bordeH.length) return;
      /* lo que se recorta se mide en la cara traccionada bajo el apoyo: la inferior
         en los pilares, la superior en los pilotes */
      const caras = hu.nombre.startsWith('Pt') ? ['xt', 'yt'] : ['xb', 'yb'];
      let pico = 0, cara = 0;
      for (const clave of ['wa', 'wq']) for (const c of ['xb', 'yb', 'xt', 'yt']) {
        const abajo = c.endsWith('b');
        const lim = abajo ? Math.max(...bordeH.map(k => nodosM[k][clave][c])) : Math.min(...bordeH.map(k => nodosM[k][clave][c]));
        dentroH.forEach(k => {
          const v = nodosM[k][clave][c];
          if (clave === 'wa' && caras.includes(c) && Math.abs(v) > pico) pico = Math.abs(v);
          nodosM[k][clave] = { ...nodosM[k][clave], [c]: abajo ? Math.min(v, lim) : Math.max(v, lim) };
        });
        if (clave === 'wa' && caras.includes(c)) cara = Math.max(cara, Math.abs(lim));
      }
      picos.push({ nombre: hu.nombre, pico, cara: Math.min(cara, pico) });
    });
  }

  /* --- armado (ELU para la flexión, casi permanente para la fisura) --- */
  const rhoCara = cuantiasMinimas(mat.A.id).zapataCara;
  const arm = armarLosa(nodosM, mat, h, rhoCara);
  const plano = planoArmado(malla, arm, mat, g);

  /* --- punzonamiento en cada pilar (ELU) y de cada pilote hacia arriba --- */
  const dentro = (x, y) => dentroDeLosa(g, x, y);
  const presionELU = (x, y) => {
    const r = localizar(malla, x, y);
    if (!r) return 0;
    const v = esfuerzosEn(malla, C.ELU.sol, r.ie, r.xi, r.eta);
    return v.w > 0 ? v.p : 0;
  };
  const rhoDe = (cara, hc) => {
    const [cx2, cy2] = arm.capas.filter(c => c.cara === cara);
    const dx = cantoUtil(CAPAS[cara === 'inf' ? 0 : 2], hc, mat) / 1000, dy = cantoUtil(CAPAS[cara === 'inf' ? 1 : 3], hc, mat) / 1000;
    return Math.sqrt((cx2.AsTotal / (1e6 * dx)) * (cy2.AsTotal / (1e6 * dy)));
  };
  const dMedio = hc => (cantoUtil(CAPAS[0], hc, mat) + cantoUtil(CAPAS[1], hc, mat)) / 2000;
  const punz = pil.map((p, i) => {
    const hc = cantoEn(g, p.x, p.y), Fg = fuerzasPilar(p, 'G', hc), Fq = fuerzasPilar(p, 'Q', hc);
    const VEd = EX.gG * Fg.P + EX.gQ * Fq.P;
    const M = { x: EX.gG * Fg.Mx + EX.gQ * Fq.Mx, y: EX.gG * Fg.My + EX.gQ * Fq.My };
    const ucol = GW * Math.max(D0 + (hc - h) - nf, 0);
    return { i, p, VEd, M, hc, ...punzonamiento({ p, VEd, M, presion: presionELU, pesoLosa: EX.gG * (mat.peso * hc - ucol),
      dentro, d: dMedio(hc), h: hc, rho: rhoDe('inf', hc), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk }) };
  });
  /* un recrecido bajo pilares es un capitel: además del punzonamiento dentro de él,
     el de la losa general alrededor del recrecido (EC2 6.4.2(9)) */
  const punzRecrecidos = (g.zonas || []).filter(z => +z.h > h + 1e-9).map(z => {
    const cols = pil.map((p, i) => i).filter(i => enRect(z, pil[i].x, pil[i].y));
    if (!cols.length) return null;
    const pz = { x: (+z.x0 + +z.x1) / 2, y: (+z.y0 + +z.y1) / 2, bx: Math.abs(z.x1 - z.x0), by: Math.abs(z.y1 - z.y0) };
    const VEd = cols.reduce((t, i) => t + punz[i].VEd, 0);
    const u0 = GW * Math.max(D0 - nf, 0);
    return { zona: z, cols, VEd, p: pz, ...punzonamiento({ p: pz, VEd, presion: presionELU, pesoLosa: EX.gG * (mat.peso * h - u0),
      dentro, d: dMedio(h), h, rho: rhoDe('inf', h), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk }) };
  }).filter(Boolean);
  const punzPilotes = pilotes.filter(p => p.ap !== undefined).map(p => {
    const hc = cantoEn(g, p.x, p.y), VEd = Math.max(C.ELU.sol.reaccionesApoyo[p.ap], 0);
    const pp = { x: p.x, y: p.y, bx: 0.886 * p.D, by: 0.886 * p.D };
    return { i: p.i, p: pp, VEd, hc, ...punzonamiento({ p: pp, VEd, presion: () => 0, pesoLosa: 0, dentro, d: dMedio(hc), h: hc,
      rho: rhoDe('sup', hc), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk }) };
  });

  /* --- cortante fuera de las zonas de punzonamiento (ELU), con el canto de cada
     elemento; junto a un muro rígido es el muro el que recoge la carga --- */
  const lineasRigidas = vigas.map(v => m.cargas.lineas[v.muro]);
  const cercaMuro = (x, y, r) => lineasRigidas.some(l => {
    const dx = l.x1 - l.x0, dy = l.y1 - l.y0, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? Math.min(Math.max(((x - l.x0) * dx + (y - l.y0) * dy) / L2, 0), 1) : 0;
    return Math.hypot(x - (l.x0 + t * dx), y - (l.y0 + t * dy)) < r;
  });
  const apoyosPunz = [...huellas, ...punzRecrecidos.map(z => z.p)];
  let vMax = 0, vEn = null, uMax = 0, VRdEn = 0;
  malla.elementos.forEach((e, ie) => {
    const xc = e.x0 + e.a / 2, yc = e.y0 + e.b / 2, dloc = dMedio(hEl[ie]);
    if (apoyosPunz.some(p => Math.max(Math.abs(xc - p.x) - p.bx / 2, 0) ** 2 + Math.max(Math.abs(yc - p.y) - p.by / 2, 0) ** 2 < (2 * dloc) ** 2)) return;
    if (cercaMuro(xc, yc, 2 * dloc)) return;
    const v = Math.max(Math.abs(C.ELU.campos.centro.qx[ie]), Math.abs(C.ELU.campos.centro.qy[ie]));
    const VRd = cortanteSinArmadura(Math.min(cantoUtil(CAPAS[0], hEl[ie], mat), cantoUtil(CAPAS[1], hEl[ie], mat)), arm.base.As, mat.H);
    if (v / VRd > uMax) { uMax = v / VRd; vMax = v; vEn = { x: xc, y: yc }; VRdEn = VRd; }
  });
  const cortante = { vMax, vEn, VRd: VRdEn || cortanteSinArmadura(Math.min(cantoUtil(CAPAS[0], h, mat), cantoUtil(CAPAS[1], h, mat)), arm.base.As, mat.H),
                     util: uMax, ok: uMax <= 1 + 1e-9 };

  /* --- pilotes: lo que lleva cada uno en servicio y en cálculo --- */
  const resPilotes = pilotes.filter(p => p.ap !== undefined).map(p => {
    const Rcar = C.CAR.sol.reaccionesApoyo[p.ap], Rcp = C.CP.sol.reaccionesApoyo[p.ap], Relu = C.ELU.sol.reaccionesApoyo[p.ap];
    return { ...p, Rcar, Rcp, Relu, w: wEn(p.x, p.y), util: p.Radm > 0 ? Rcar / p.Radm : null,
             ok: (!(p.Radm > 0) || Rcar <= p.Radm + 1e-9) && Rcar >= -1e-6 };
  });
  resPilotes.filter(p => p.Rcar < -1e-6).forEach(p => avisos.push(`El pilote ${p.i + 1} trabaja a tracción en servicio `
    + `(${f0(p.Rcar)} kN): hay que comprobar su resistencia al arrancamiento.`));
  const repartoPilotes = pilotes.length ? (C.CAR.sol.reaccionApoyos || 0) / Math.max(C.CAR.total, 1e-9) : 0;

  /* --- equilibrio frente a la subpresión (CTE 7.4.3: 0,9·G ≥ U) --- */
  const flotacion = U > 0.01 ? { U, G: cG.totalBruto, u: Math.max(...uEl), FS: 0.9 * cG.totalBruto / U,
                                 ok: 0.9 * cG.totalBruto >= U - 1e-9 } : null;

  /* --- deslizamiento con los cortantes de los pilares (CTE 4.2.3.1: δ = 3/4·φ′, a = cu sin drenaje) --- */
  let Hx = 0, Hy = 0;
  pil.forEach(p => { Hx += (+p.HxG || 0) + (+p.HxQ || 0); Hy += (+p.HyG || 0) + (+p.HyQ || 0); });
  const Ht = Math.hypot(Hx, Hy);
  let desliz = null;
  if (Ht > 0.01) {
    const ap = estratoA(m.estratos, D0 + 0.01);
    const NG = Math.max(cG.total - (C.CAR.sol.reaccionApoyos || 0) * cG.total / Math.max(C.CAR.total, 1e-9), 0);
    const Rdr = NG * Math.tan(rad(0.75 * (+ap.phi || 0)));
    const Rund = ap.dr === 'coh' && +ap.cu > 0 ? +ap.cu * A : Infinity;
    const R = Math.min(Rdr, Rund);
    desliz = { H: Ht, N: NG, R, FS: R / Ht, und: Rund < Rdr, estrato: ap.n, ok: R / Ht >= 1.5 - 1e-9 };
  }

  /* --- tabla por pilar --- */
  const presionHuella = (p) => {
    const ks = malla.nodos.map((nd, k) => k).filter(k => Math.abs(malla.nodos[k].x - p.x) <= p.bx / 2 + 1e-6
      && Math.abs(malla.nodos[k].y - p.y) <= p.by / 2 + 1e-6);
    return ks.length ? ks.reduce((t, k) => t + car.p[k], 0) / ks.length : 0;
  };
  const tablaPilares = pil.map((p, i) => ({
    nombre: 'P' + (i + 1), x: p.x, y: p.y, N: (+p.G || 0) + (+p.Q || 0),
    Mx: (+p.MxG || 0) + (+p.MxQ || 0), My: (+p.MyG || 0) + (+p.MyQ || 0),
    Hx: (+p.HxG || 0) + (+p.HxQ || 0), Hy: (+p.HyG || 0) + (+p.HyQ || 0),
    w: wEn(p.x, p.y), wLp: cons ? cons.puntos[i].wLp : null, p: presionHuella(p), punz: punz[i],
  }));

  /* --- mediciones --- */
  const kgM2 = As => As * 1e-6 * 7850;                                   // kg por m² de losa y capa
  const aceroBase = 4 * kgM2(arm.base.As) * A;
  const aceroRef = plano.kg;
  const acePunz = [...punz, ...punzPilotes].reduce((t, z) => t + (z.armadura ? z.armadura.kg : 0), 0);
  const med = { area: A, hormigon: volumen * (Amalla > 0 ? A / Amalla : 1), limpieza: A * 0.10,
                acero: (aceroBase + aceroRef) * 1.10 + acePunz, aceroBase, aceroRef, acePunz };
  med.cuantia = med.acero / med.hormigon;

  /* --- comprobaciones --- */
  const comp = [];
  const deDonde = { estudio: 'del estudio', asiento: 'del ensayo de placa, por asiento', hundimiento: 'por hundimiento' }[origenSadm];
  comp.push({ g: 'terreno', c: 'Tensión media sobre el terreno', ok: pmed <= sadm + 1e-9,
    v: `σmed ${f1(pmed)} kPa`, e: `≤ σadm ${f0(sadm)} kPa (${deDonde})` });
  comp.push({ g: 'terreno', c: 'Tensión máxima sobre el terreno', ok: pE.max <= 1.25 * sadm + 1e-9,
    v: `σmáx ${f1(pE.max)} kPa en (${f2(pE.enMax.x)}; ${f2(pE.enMax.y)})`, e: `≤ 1,25·σadm ${f0(1.25 * sadm)} kPa` });
  comp.push({ g: 'terreno', c: 'Hundimiento de la losa (CTE anejo F)', ok: hund.FS >= 3 - 1e-9,
    v: `FS = ${f2(hund.FS)} · qh ${f0(hund.qh)} frente a ${f1(hund.sigma)} kPa en ${f2(hund.Bs)} × ${f2(hund.Ls)} m`
      + (hund.fase === 'CP' ? ', sin drenaje' : ''), e: '≥ 3,00' });
  if (desliz) comp.push({ g: 'terreno', c: 'Deslizamiento de la losa (CTE 4.2.3.1)', ok: desliz.ok,
    v: `FS = ${f2(desliz.FS)} · resiste ${f0(desliz.R)} frente a ${f0(desliz.H)} kN` + (desliz.und ? ', sin drenaje' : ''), e: '≥ 1,50' });
  if (flotacion) comp.push({ g: 'terreno', c: 'Subpresión (CTE 7.4.3)', ok: flotacion.ok,
    v: `0,9·G = ${f0(0.9 * flotacion.G)} kN frente a U = ${f0(flotacion.U)} kN`, e: '0,9·G ≥ U' });
  comp.push({ g: 'terreno', c: 'Asiento máximo', ok: wE.max * 1000 <= EX.asiento + 1e-9, els: true,
    v: `${f1(wE.max * 1000)} mm en (${f2(wE.enMax.x)}; ${f2(wE.enMax.y)})`, e: `≤ ${f0(EX.asiento)} mm` });
  if (dist) comp.push({ g: 'terreno', c: 'Distorsión angular entre pilares', ok: dist.beta <= 1 / EX.distorsion + 1e-12, els: true,
    v: `1/${f0(1 / Math.max(dist.beta, 1e-9))} entre P${dist.i + 1} y P${dist.j + 1}`, e: `≤ 1/${f0(EX.distorsion)}` });
  if (cons) {
    comp.push({ g: 'terreno', c: 'Asiento a largo plazo, con la consolidación', ok: cons.wmax * 1000 <= EX.asiento + 1e-9, els: true,
      v: `${f1(cons.wmax * 1000)} mm`, e: `≤ ${f0(EX.asiento)} mm` });
    if (cons.dist) comp.push({ g: 'terreno', c: 'Distorsión angular a largo plazo', ok: cons.dist.beta <= 1 / EX.distorsion + 1e-12, els: true,
      v: `1/${f0(1 / Math.max(cons.dist.beta, 1e-9))} entre P${cons.dist.i + 1} y P${cons.dist.j + 1}`, e: `≤ 1/${f0(EX.distorsion)}` });
  }
  resPilotes.forEach(p => { if (p.Radm > 0) comp.push({ g: 'terreno', c: `Carga del pilote ${p.i + 1}`, ok: p.ok, els: true,
    v: `${f0(p.Rcar)} kN en servicio`, e: `≤ ${f0(p.Radm)} kN` }); });
  arm.capas.forEach(c => comp.push({ g: 'armado', c: 'Flexión · ' + c.nom, ok: c.AsTotal >= c.AsMax - 1e-6 && isFinite(c.AsMax),
    v: `As nec ${f0(c.AsMax)} mm²/m, dispuesta ${f0(c.AsTotal)} mm²/m`, e: 'As ≥ As nec' }));
  arm.capas.forEach(c => { if (c.Mqp > 0) comp.push({ g: 'armado', c: 'Fisuración · ' + c.nom, ok: c.wk <= mat.amb.wmax + 1e-9, els: true,
    v: `wk ${f2(c.wk)} mm`, e: `≤ ${f1(mat.amb.wmax)} mm` }); });
  comp.push({ g: 'armado', c: 'Cortante fuera de pilares y pilotes', ok: cortante.ok,
    v: `Vd ${f1(vMax)} kN/m frente a VRd,c ${f1(cortante.VRd)} kN/m`, e: 'sin armadura transversal' });
  const textoPunz = z => (z.armadura
    ? `con cercos: ${z.armadura.ramas} ramas Ø${z.armadura.phi} por perímetro, ${z.armadura.perimetros} perímetros a ${f2(z.armadura.sr)} m`
    : `vEd ${f2(z.vEd)} frente a vRd ${f2(z.vRd)} MPa a ${f2(z.a)} m`);
  punz.forEach(z => comp.push({ g: 'punzonamiento', c: `Punzonamiento del pilar P${z.i + 1} (${z.posicion})`, ok: z.ok,
    v: z.ok || z.vEd0 <= z.vRdMax ? textoPunz(z) : `en la cara vEd ${f2(z.vEd0)} > vRd,máx ${f2(z.vRdMax)} MPa: hace falta más canto`,
    e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));
  punzRecrecidos.forEach(z => comp.push({ g: 'punzonamiento', ok: z.ok,
    c: `Punzonamiento alrededor del recrecido de ${z.cols.map(i => 'P' + (i + 1)).join(', ')}`,
    v: textoPunz(z), e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));
  punzPilotes.forEach(z => comp.push({ g: 'punzonamiento', c: `Punzonamiento del pilote ${z.i + 1}`, ok: z.ok,
    v: textoPunz(z), e: z.armadura ? 'vEd ≤ vRd,cs' : 'vEd ≤ vRd' }));

  return {
    modelo: m, EX, mat, malla, A, Amalla, D, hEl, sub, C, presiones, hund, asientos, despegue, arm, plano, punz, punzPilotes, punzRecrecidos,
    cortante, med, comp, avisos, cG, cQ, U, flotacion, desliz, cons, picos, pilotes: resPilotes, repartoPilotes, vigas, tablaPilares,
    ok: comp.filter(x => !x.els).every(x => x.ok),
    okServicio: comp.filter(x => x.els).every(x => x.ok),
  };
}
