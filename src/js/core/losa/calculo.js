/* ============================================================
   HINCA Suite · Losas · Cálculo completo
   ------------------------------------------------------------
   1 · Malla y parámetros del terreno (C1, C2).
   2 · Tres combinaciones, cada una resuelta aparte (con el terreno
       sin tracciones no vale superponer): ELU para el armado y el
       punzonamiento; característica para tensiones, asientos y
       despegue; casi permanente para la fisuración.
   3 · Comprobaciones y mediciones.
   ============================================================ */
import { hormigon, acero, ambiente, cuantiasMinimas, areaBarra } from '../muro/materiales.js';
import { cortanteSinArmadura } from '../muro/seccion.js';
import { ARMADO_CTE } from '../muro/calculo.js';
import { generarMalla, dentroDeLosa, areaLosa, cajaLosa } from './malla.js';
import { calcularPlaca, localizar, esfuerzosEn } from './placa.js';
import { parametrosDelPerfil, balastoDePlaca, categoriaExplanada, EXPLANADAS, estratoA,
         hundimientoLosa } from './subsuelo.js';
import { woodArmer, armarLosa, punzonamiento, cantoUtil, CAPAS } from './armado.js';

const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : '∞');
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '∞');
const f0 = x => (isFinite(x) ? String(Math.round(x)) : '∞');

/** Lo que se exige y los coeficientes de las acciones. */
export function exigenciasLosa(n = {}) {
  const A = ARMADO_CTE[n.armado] || ARMADO_CTE.cte;
  return { gG: A.gG, gQ: A.gQ, armado: A.nom, sadm: +n.sadm || 200, psi2: n.psi2 != null ? +n.psi2 : 0.3,
           distorsion: +n.distorsion || 500, asiento: +n.asiento || 50 };
}

const solape = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** Cargas de un grupo ('G' o 'Q') en la malla: uniformes por elemento y puntuales. */
export function cargasDeGrupo(m, malla, grupo, pesoPropio) {
  const c = m.cargas;
  const qe = new Float64Array(malla.elementos.length).fill((+((c.uniforme || {})[grupo]) || 0) + pesoPropio);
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
  /* el pilar reparte su axil en su sección, que es como llega a la losa */
  for (const p of c.pilares || []) {
    const P = +p[grupo] || 0;
    if (!P) continue;
    const n = 6;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = p.x - p.bx / 2 + (i + 0.5) * p.bx / n, y = p.y - p.by / 2 + (j + 0.5) * p.by / n;
      if (dentroDeLosa(m.geom, x, y)) puntos.push({ x, y, P: P / (n * n) }); else fuera += P / (n * n);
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
  malla.elementos.forEach((e, ie) => { total += qe[ie] * e.a * e.b; });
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

/** Cálculo completo de la losa. */
export function calcularLosa(m) {
  const EX = exigenciasLosa(m.normativa);
  const g = m.geom, h = +g.h;
  const avisos = [];
  const mat = {
    H: hormigon(m.material.hormigon), A: acero(m.material.acero), amb: ambiente(m.material.ambiente),
    recInf: +m.material.recInf || 50, recSup: +m.material.recSup || 35,
    diametros: m.material.diametros, peso: +m.material.peso || 25, nu: +m.material.nu || 0.2,
  };
  const malla = generarMalla(g, m.cargas);
  const A = areaLosa(g), caja = cajaLosa(g);
  const D = mat.H.Ecm * 1000 * h ** 3 / (12 * (1 - mat.nu ** 2));        // kN·m

  /* cargas por grupo */
  const cG = cargasDeGrupo(m, malla, 'G', mat.peso * h);
  const cQ = cargasDeGrupo(m, malla, 'Q', 0);
  if (cG.fuera + cQ.fuera > 0.5) avisos.push(`Hay ${f0(cG.fuera + cQ.fuera)} kN de cargas fuera de la losa: no se han tenido en cuenta.`);

  /* terreno */
  const S = m.subsuelo;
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
    const apoyo = estratoA(m.estratos, +g.D + 0.01);
    const granular = P.terreno === 'granular' ? true : P.terreno === 'cohesivo' ? false : apoyo.dr !== 'coh';
    const k = balastoDePlaca({ Dp: +P.Dp || 300, Ev, granular, B: Bx, L: By });
    sub = { modelo: 'placa', C1: k.ksBL, C2: 0, ...k, Dp: +P.Dp || 300, Ev, Ev1, Ev2, ciclo: Ev === Ev2 ? 'Ev2' : 'Ev1',
            K: Ev1 && Ev2 ? Ev2 / Ev1 : null, categoria: Ev2 ? categoriaExplanada(Ev2) : null, porCategoria, granular,
            apoyo: apoyo.n };
    avisos.push('El balasto sale de un ensayo de placa pequeño frente a la losa: el CTE (E.5.9) recomienda contrastarlo '
      + 'con la deformabilidad del terreno en toda la zona de influencia, sobre todo si hay estratos blandos bajo el ensayado.');
  } else {
    const qCar = (cG.total + cQ.total) / A;
    sub = { modelo: 'perfil', ...parametrosDelPerfil({ q: qCar, Bx: caja.x1 - caja.x0, By: caja.y1 - caja.y0,
             D: +g.D, estratos: m.estratos, nf: +m.agua.nf, m: +S.m }), qCar };
    if (sub.estimados.length) avisos.push(`Sin módulo de deformación en ${sub.estimados.join(', ')}: se ha estimado `
      + 'con el golpeo o la resistencia sin drenaje. Conviene tomarlo del estudio geotécnico.');
  }

  /* las tres combinaciones */
  const combinar = (fG, fQ) => {
    const qe = cG.qe.map((v, i) => fG * v + fQ * cQ.qe[i]);
    const puntos = [...cG.puntos.map(p => ({ ...p, P: fG * p.P })), ...cQ.puntos.map(p => ({ ...p, P: fQ * p.P }))];
    const sol = calcularPlaca(malla, { D, nu: mat.nu, C1: sub.C1, C2: sub.C2, qElemento: (e, ie) => qe[ie],
      puntos, sinTraccion: S.sinTraccion !== false, borde: S.borde !== false && sub.C2 > 0 });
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
     superficie y proporción --- */
  let Px = 0, Py = 0, Pt = 0, Ax = 0, Ay = 0;
  for (const cg of [cG, cQ]) {
    cg.puntos.forEach(p => { Px += p.P * p.x; Py += p.P * p.y; Pt += p.P; });
    malla.elementos.forEach((e, ie) => {
      const F = cg.qe[ie] * e.a * e.b;
      Px += F * (e.x0 + e.a / 2); Py += F * (e.y0 + e.b / 2); Pt += F;
    });
  }
  malla.elementos.forEach(e => { Ax += e.a * e.b * (e.x0 + e.a / 2); Ay += e.a * e.b * (e.y0 + e.b / 2); });
  const fEq = Math.sqrt(A / (Bx * By));
  const hund = hundimientoLosa({ estratos: m.estratos, D: +g.D, nf: +m.agua.nf, B: Bx * fEq, L: By * fEq,
    eB: Pt > 0 ? Px / Pt - Ax / A : 0, eL: Pt > 0 ? Py / Pt - Ay / A : 0, V: C.CAR.total });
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
  const pmed = C.CAR.total / A;
  const presiones = { pmax: pE.max, enMax: pE.enMax, pmin: pE.min, pmed, sadm, origenSadm,
                      ok: pmed <= sadm + 1e-9 && pE.max <= 1.25 * sadm + 1e-9 };
  /* --- asientos y distorsión entre pilares (característica) --- */
  const wEn = (x, y, cmb = C.CAR) => {
    const r = localizar(malla, x, y);
    return r ? esfuerzosEn(malla, cmb.sol, r.ie, r.xi, r.eta).w : 0;
  };
  const pil = m.cargas.pilares || [];
  let dist = null;
  pil.forEach((a, i) => {
    const wa = wEn(a.x, a.y);
    const otros = pil.map((b, j) => ({ j, L: Math.hypot(b.x - a.x, b.y - a.y) })).filter(o => o.j !== i);
    const Lmin = Math.min(...otros.map(o => o.L));
    otros.filter(o => o.L <= 1.25 * Lmin + 1e-9).forEach(o => {
      const b = pil[o.j], beta = Math.abs(wa - wEn(b.x, b.y)) / o.L;
      if (!dist || beta > dist.beta) dist = { beta, i, j: o.j, L: o.L };
    });
  });
  const asientos = { wmax: wE.max, enMax: wE.enMax, wmin: wE.min, dist,
                     ok: wE.max * 1000 <= EX.asiento + 1e-9 && (!dist || dist.beta <= 1 / EX.distorsion + 1e-12) };
  const despegue = { CAR: C.CAR.sol.despegue, ELU: C.ELU.sol.despegue };
  if (despegue.CAR > 0.005) avisos.push(`Con las cargas de servicio se despega el ${f1(100 * despegue.CAR)} % de la losa: `
    + 'el terreno no trabaja a tracción y en esa zona no apoya.');

  /* --- armado (ELU para la flexión, casi permanente para la fisura) --- */
  const elu = C.ELU.campos.nodo, cp = C.CP.campos.nodo;
  const Atrib = new Float64Array(malla.nodos.length);
  malla.elementos.forEach(e => e.n.forEach(nd => { Atrib[nd] += e.a * e.b / 4; }));
  const nodosM = malla.nodos.map((nd, i) => ({
    ...nd, A: Atrib[i],
    wa: woodArmer(elu.mx[i], elu.my[i], elu.mxy[i]),
    wq: woodArmer(cp.mx[i], cp.my[i], cp.mxy[i]),
  }));
  const rhoCara = cuantiasMinimas(mat.A.id).zapataCara;
  const arm = armarLosa(nodosM, mat, h, rhoCara);

  /* --- punzonamiento en cada pilar (ELU) --- */
  const dentro = (x, y) => dentroDeLosa(g, x, y);
  const presionELU = (x, y) => {
    const r = localizar(malla, x, y);
    if (!r) return 0;
    const v = esfuerzosEn(malla, C.ELU.sol, r.ie, r.xi, r.eta);
    return v.w > 0 ? v.p : 0;
  };
  const capInf = arm.capas.filter(c => c.cara === 'inf');
  const dxb = cantoUtil(CAPAS[0], h, mat) / 1000, dyb = cantoUtil(CAPAS[1], h, mat) / 1000;
  const dPunz = (dxb + dyb) / 2;
  const rhoPunz = Math.sqrt((capInf[0].AsTotal / (1e6 * dxb)) * (capInf[1].AsTotal / (1e6 * dyb)));
  const punz = pil.map((p, i) => ({
    i, p, VEd: EX.gG * (+p.G || 0) + EX.gQ * (+p.Q || 0),
    ...punzonamiento({ p, VEd: EX.gG * (+p.G || 0) + EX.gQ * (+p.Q || 0), presion: presionELU,
      pesoLosa: EX.gG * mat.peso * h, dentro, d: dPunz, rho: rhoPunz, H: mat.H }),
  }));

  /* --- cortante fuera de las zonas de punzonamiento (ELU) --- */
  let vMax = 0, vEn = null;
  malla.elementos.forEach((e, ie) => {
    const xc = e.x0 + e.a / 2, yc = e.y0 + e.b / 2;
    if (pil.some(p => Math.max(Math.abs(xc - p.x) - p.bx / 2, 0) ** 2 + Math.max(Math.abs(yc - p.y) - p.by / 2, 0) ** 2 < (2 * dPunz) ** 2)) return;
    const v = Math.max(Math.abs(C.ELU.campos.centro.qx[ie]), Math.abs(C.ELU.campos.centro.qy[ie]));
    if (v > vMax) { vMax = v; vEn = { x: xc, y: yc }; }
  });
  const VRd = cortanteSinArmadura(Math.min(dxb, dyb) * 1000, arm.base.As, mat.H);
  const cortante = { vMax, vEn, VRd, ok: vMax <= VRd + 1e-9 };

  /* --- mediciones --- */
  const kgM2 = As => As * 1e-6 * 7850;                                   // kg por m² de losa y capa
  const aceroBase = 4 * kgM2(arm.base.As) * A;
  const aceroRef = arm.capas.reduce((s, c) => s + (c.refuerzo ? kgM2(c.refuerzo.As) * c.Arefuerzo : 0), 0);
  const med = { area: A, hormigon: A * h, limpieza: A * 0.10, acero: (aceroBase + aceroRef) * 1.10,
                aceroBase, aceroRef };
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
  comp.push({ g: 'terreno', c: 'Asiento máximo', ok: wE.max * 1000 <= EX.asiento + 1e-9, els: true,
    v: `${f1(wE.max * 1000)} mm en (${f2(wE.enMax.x)}; ${f2(wE.enMax.y)})`, e: `≤ ${f0(EX.asiento)} mm` });
  if (dist) comp.push({ g: 'terreno', c: 'Distorsión angular entre pilares', ok: dist.beta <= 1 / EX.distorsion + 1e-12, els: true,
    v: `1/${f0(1 / Math.max(dist.beta, 1e-9))} entre P${dist.i + 1} y P${dist.j + 1}`, e: `≤ 1/${f0(EX.distorsion)}` });
  arm.capas.forEach(c => comp.push({ g: 'armado', c: 'Flexión · ' + c.nom, ok: c.AsTotal >= c.AsMax - 1e-6 && isFinite(c.AsMax),
    v: `As nec ${f0(c.AsMax)} mm²/m, dispuesta ${f0(c.AsTotal)} mm²/m`, e: 'As ≥ As nec' }));
  arm.capas.forEach(c => { if (c.Mqp > 0) comp.push({ g: 'armado', c: 'Fisuración · ' + c.nom, ok: c.wk <= mat.amb.wmax + 1e-9, els: true,
    v: `wk ${f2(c.wk)} mm`, e: `≤ ${f1(mat.amb.wmax)} mm` }); });
  comp.push({ g: 'armado', c: 'Cortante fuera de los pilares', ok: cortante.ok,
    v: `Vd ${f1(vMax)} kN/m frente a VRd,c ${f1(VRd)} kN/m`, e: 'sin armadura transversal' });
  punz.forEach(z => comp.push({ g: 'punzonamiento', c: `Punzonamiento del pilar P${z.i + 1} (${z.posicion})`, ok: z.ok,
    v: `vEd ${f2(z.vEd)} frente a vRd ${f2(z.vRd)} MPa a ${f2(z.a)} m`, e: 'vEd ≤ vRd' }));

  return {
    modelo: m, EX, mat, malla, A, D, sub, C, presiones, hund, asientos, despegue, arm, punz, cortante, med, comp, avisos,
    cG, cQ,
    ok: comp.filter(x => !x.els).every(x => x.ok),
    okServicio: comp.filter(x => x.els).every(x => x.ok),
  };
}
