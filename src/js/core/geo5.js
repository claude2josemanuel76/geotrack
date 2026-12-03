/* ============================================================
   HINCA Suite · Pantallas como GEO5 «Diseño de muros pantalla»
   ------------------------------------------------------------
   La metodología «GEO5 · Estándar (factor de seguridad)» de los
   Criterios: reproduce los criterios del programa de Fine para que,
   en las mismas condiciones, los resultados coincidan (ayuda de
   GEO5 2026, apartados de presiones y de diseño de pantallas).

   Presiones
   · Activa de Coulomb: σa = σz·Ka − 2·c·Kac, con la Kac de GEO5,
     Kac = cos φ·cos β / (1 + sen(φ + δ − β)) para el muro vertical,
     y su componente horizontal σa·cos δ.
   · Pasiva de Caquot-Kérisel: σp = σz·Kp·ψ + 2·c·√(Kp·ψ), Kp de la
     tabla para δ = −φ y ψ por |δ| < φ; componente horizontal
     σp·cos δ; o de Coulomb con δ entero, si se elige.
   · Sin drenaje: σ = σz ∓ 2·cu·√(1 + a/cu).
   · Presión mínima de dimensionamiento: en los estratos con
     cohesión la activa no baja de 0,2·σz.
   · Coeficiente de reducción de la presión pasiva del usuario.

   Profundidad y esfuerzos
   · Voladizo: punto de giro con Mresistente/Mvolcador = FS y, por
     debajo, el pie se alarga hasta equilibrar los cortantes con la
     contrapresión (pasiva detrás menos activa delante).
   · Anclada con el pie empotrado (viga equivalente): punto de carga
     nula u; viga superior con los anclajes y un apoyo en u; viga
     inferior de longitud x con el equilibrio de momentos respecto
     del pie, cargada con la reacción en u; y el alargamiento Δx por
     el equilibrio de cortantes.
   · Anclada con el pie apoyado (soporte libre): el pie donde el
     momento y el cortante son nulos (reacción del pie cero).
   En las ancladas el factor de seguridad no interviene: solo el
   coeficiente de reducción de la pasiva, como en GEO5.

   Carriles y perfiles: bajo el fondo, todas las presiones por el
   coeficiente k = (1,5·b + 0,5)/s ≤ 1 que GEO5 calcula para las
   secciones I (b, ancho del patín).
   ============================================================ */
import { DZ, KaCo, hincabilidad, capacidad, aValorDeCalculo, separacionDiscreto } from './calculo.js';
import { PERFILES, discretosDe } from './catalogos.js';

const rad = g => g * Math.PI / 180;

/* Caquot-Kérisel, muro vertical (α = 0) y terreno horizontal (β = 0), δ = −φ */
export const KP_CAQUOT = [[0, 1], [10, 1.64], [15, 2.19], [20, 3.01], [25, 4.29], [30, 6.42], [35, 10.2], [40, 17.5], [45, 33.5]];
/* coeficiente de reducción ψ por φ (filas) y δ/φ (columnas 1, 0,8, 0,6, 0,4, 0,2, 0) */
export const PSI_RAZON = [1, 0.8, 0.6, 0.4, 0.2, 0];
export const PSI_CAQUOT = [
  [10, [1.00, 0.989, 0.962, 0.929, 0.898, 0.864]],
  [15, [1.00, 0.979, 0.934, 0.881, 0.830, 0.775]],
  [20, [1.00, 0.968, 0.901, 0.824, 0.752, 0.678]],
  [25, [1.00, 0.954, 0.860, 0.759, 0.666, 0.574]],
  [30, [1.00, 0.937, 0.811, 0.686, 0.574, 0.467]],
  [35, [1.00, 0.916, 0.752, 0.603, 0.475, 0.362]],
  [40, [1.00, 0.886, 0.682, 0.512, 0.375, 0.262]],
  [45, [1.00, 0.848, 0.600, 0.414, 0.276, 0.174]],
];

/** Kp de Caquot-Kérisel (δ = −φ), interpolado linealmente entre los valores de la tabla,
    como GEO5 (comprobado con sus listados: φ 19° y 38,5° con δ = 0). */
export function kpTablaCaquot(phi) {
  const f = Math.min(Math.max(phi, 0), 45);
  for (let i = 1; i < KP_CAQUOT.length; i++) {
    const [f0, k0] = KP_CAQUOT[i - 1], [f1, k1] = KP_CAQUOT[i];
    if (f <= f1 + 1e-12) return k0 + (k1 - k0) * (f - f0) / (f1 - f0);
  }
  return KP_CAQUOT[KP_CAQUOT.length - 1][1];
}

/** ψ por |δ|/φ, interpolado en las dos direcciones. */
export function psiCaquot(phi, delta) {
  if (!(phi > 0)) return 1;
  const r = Math.min(Math.abs(delta) / phi, 1);
  const fila = f => {
    const v = PSI_CAQUOT.find(x => x[0] === f)[1];
    for (let j = 1; j < PSI_RAZON.length; j++) {
      const r0 = PSI_RAZON[j - 1], r1 = PSI_RAZON[j];
      if (r >= r1 - 1e-12) return v[j - 1] + (v[j] - v[j - 1]) * (r0 - r) / (r0 - r1);
    }
    return v[v.length - 1];
  };
  const f = Math.min(Math.max(phi, 10), 45);
  const i = Math.min(Math.floor((f - 10) / 5), 6), f0 = 10 + 5 * i;
  const a = fila(f0), b = fila(Math.min(f0 + 5, 45));
  return a + (b - a) * (f - f0) / 5;
}

/** Kp·ψ de Caquot-Kérisel. */
export const kpCaquot = (phi, delta) => kpTablaCaquot(phi) * psiCaquot(phi, delta);

/** Pasiva de Coulomb con δ entero (muro vertical, terreno horizontal). */
export function kpCoulomb(phi, delta) {
  if (!(phi > 0)) return 1;
  const f = rad(phi), d = rad(Math.min(Math.abs(delta), phi));
  const s = Math.sqrt(Math.sin(f + d) * Math.sin(f) / Math.cos(d));
  return s >= 1 ? 50 : Math.cos(f) ** 2 / (Math.cos(d) * (1 - s) ** 2);
}

/**
 * Coeficiente de reducción de las presiones bajo el fondo de la zanja que GEO5 calcula
 * para una pantalla de perfiles I o de pilotes rectangulares de ancho b a la separación a
 * (ayuda de GEO5, «Cálculo automático del coeficiente de reducción de presión por debajo
 * de fondo de la zanja»): k = (1,5·b + 0,5)/a con b ≤ 1 m, (b + 1)/a con b mayor, y k ≤ 1.
 * El carril de 54 kg (patín de 140 mm) a 0,50 m da 1,42, es decir, 1,00.
 */
export function coefZanjaGEO5(b, a) {
  if (!(a > 0)) return 1;
  return Math.min((b <= 1 ? 1.5 * b + 0.5 : b + 1) / a, 1);
}

/** Kac de la activa de Coulomb según GEO5 (muro vertical, terreno con β). */
export function kacGEO5(phi, delta, beta = 0) {
  const f = rad(phi), d = rad(Math.min(delta, phi)), b = rad(beta);
  return Math.cos(f) * Math.cos(b) / (1 + Math.sin(f + d - b));
}

/**
 * Presiones horizontales de GEO5 en una profundidad (para el perfil de empujes).
 * La presión mínima de dimensionamiento va sobre la tensión del terreno sin la sobrecarga
 * de superficie q (en el listado, 0,2·28 = 5,60 kPa a 1,40 m bajo un relleno de γ 20 con
 * q = 10). La pasiva detrás (ppR), que solo sirve para el alargamiento del pie, va entera.
 * @returns {{pa, pp, ppR, paE}}  activa detrás, pasiva delante, pasiva detrás, activa delante (kPa)
 */
export function presionesGEO5(o) {
  const { L, und, svR, svE, sigT, sigE, dq, g5, alfa, beta } = o;
  const q = +o.q || 0;
  const reduc = g5.reduc > 0 ? g5.reduc : 1;
  if (und) {
    const K = 2 * L.cu * Math.sqrt(1 + alfa);
    let pa = Math.max(sigT + dq - K, 0);
    if (g5.minimo) pa = Math.max(pa, 0.2 * (sigT + dq - q));
    let paE = Math.max(sigE - K, 0);
    if (g5.minimo) paE = Math.max(paE, 0.2 * sigE);
    return { pa, pp: (sigE + K) * reduc, ppR: sigT + K, paE };
  }
  const phi = +L.phi || 0, delta = phi * (+L.dd || 0), c = +L.c || 0;
  const cd = Math.cos(rad(Math.min(delta, phi)));
  const ka = KaCo(phi, delta, beta || 0), kac = kacGEO5(phi, delta, beta || 0);
  const act = (sv, qs) => {
    let p = Math.max(ka * sv - 2 * c * kac, 0) * cd;
    if (g5.minimo && c > 0) p = Math.max(p, 0.2 * (sv - qs));
    return p;
  };
  const kp = g5.pasiva === 'coulomb' ? kpCoulomb(phi, delta) : kpCaquot(phi, delta);
  const pas = sv => (kp * sv + 2 * c * Math.sqrt(kp)) * cd;
  return { pa: act(svR + dq, q), pp: pas(svE) * reduc, ppR: pas(svR), paE: act(svE, 0) };
}

/* ---------- viga continua con apoyos rígidos (EI constante) ---------- */
/**
 * Reacciones de una viga de 0 a zFin cargada con la presión neta p(z) (kN/m por metro,
 * positiva hacia la excavación) y apoyada en las cotas `apoyos`.
 * @returns {number[]} reacciones (kN/m), positivas cuando sujetan la viga contra la excavación
 */
export function reaccionesViga(p, zFin, apoyos) {
  const paso = 0.1, rd = z => Math.round(z * 1e6) / 1e6;
  const zF = rd(zFin), ap = apoyos.map(rd);
  const zs = new Set();
  for (let z = 0; z < zF - 1e-9; z += paso) zs.add(rd(z));
  zs.add(zF);
  ap.forEach(a => zs.add(Math.min(a, zF)));
  const nodos = [...zs].filter(z => z <= zF + 1e-9).sort((a, b) => a - b);
  const n = nodos.length, nd = 2 * n;
  const K = Array.from({ length: nd }, () => new Float64Array(nd)), F = new Float64Array(nd);
  for (let e = 0; e < n - 1; e++) {
    const L = nodos[e + 1] - nodos[e];
    if (!(L > 1e-9)) continue;
    const k = [[12, 6 * L, -12, 6 * L], [6 * L, 4 * L * L, -6 * L, 2 * L * L], [-12, -6 * L, 12, -6 * L], [6 * L, 2 * L * L, -6 * L, 4 * L * L]];
    const g = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) K[g[a]][g[b]] += k[a][b] / (L ** 3);
    const q1 = p(nodos[e]), q2 = p(nodos[e + 1]);
    F[g[0]] += L * (7 * q1 + 3 * q2) / 20; F[g[1]] += L * L * (3 * q1 + 2 * q2) / 60;
    F[g[2]] += L * (3 * q1 + 7 * q2) / 20; F[g[3]] -= L * L * (2 * q1 + 3 * q2) / 60;
  }
  const iAp = ap.map(a => nodos.findIndex(z => Math.abs(z - Math.min(a, zF)) < 1e-9));
  const Ko = K.map(f => Float64Array.from(f)), Fo = Float64Array.from(F);
  iAp.forEach(i => { const r = 2 * i; K[r].fill(0); for (let j = 0; j < nd; j++) K[j][r] = 0; K[r][r] = 1; F[r] = 0; });
  const d = resolver(K, F);
  return iAp.map(i => { const r = 2 * i; let s = -Fo[r]; for (let j = 0; j < nd; j++) s += Ko[r][j] * d[j]; return -s; });
}

function resolver(K, F) {
  const n = F.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(K[r][i]) > Math.abs(K[p][i])) p = r;
    if (p !== i) { [K[p], K[i]] = [K[i], K[p]]; [F[p], F[i]] = [F[i], F[p]]; }
    const d = K[i][i]; if (Math.abs(d) < 1e-14) continue;
    for (let r = i + 1; r < n; r++) {
      const fa = K[r][i] / d; if (!fa) continue;
      for (let c = i; c < n; c++) K[r][c] -= fa * K[i][c];
      F[r] -= fa * F[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = F[i];
    for (let c = i + 1; c < n; c++) s -= K[i][c] * x[c];
    x[i] = Math.abs(K[i][i]) > 1e-14 ? s / K[i][i] : 0;
  }
  return x;
}

/* leyes de momentos por estática, con las reacciones de los apoyos: por tramos entre
   apoyos, con la carga de cada paso integrada (trapecio) en el cortante y en el momento */
function leyes(pNeta, zFin, apoyos, reac) {
  const cortes = [...new Set([0, ...apoyos.filter(z => z > 0 && z < zFin), zFin])].sort((a, b) => a - b);
  let V = 0, M = 0, Mmax = 0, zMmax = 0, Vmax = 0;
  const zs = [0], Ms = [0], ps = [pNeta(0)];
  let ultimo = 0;
  const aplica = z => {
    apoyos.forEach((a, i) => { if (Math.abs(a - z) < 1e-9) V -= reac[i]; });
    /* el cortante justo por debajo del apoyo cuenta, salvo el residuo en el pie */
    if (z < zFin - 1e-9) Vmax = Math.max(Vmax, Math.abs(V));
  };
  aplica(0);
  for (let t = 0; t < cortes.length - 1; t++) {
    const z0 = cortes[t], z1 = cortes[t + 1];
    const n = Math.max(Math.ceil((z1 - z0) / (DZ / 2)), 1), dz = (z1 - z0) / n;
    for (let k = 0; k < n; k++) {
      const za = z0 + k * dz, zb = za + dz, pa = pNeta(za), pb = pNeta(zb);
      /* carga trapecial en el paso: cortante y momento exactos para una carga lineal */
      M += V * dz + dz * dz * (2 * pa + pb) / 6;
      V += (pa + pb) / 2 * dz;
      Vmax = Math.max(Vmax, Math.abs(V));
      if (Math.abs(M) > Math.abs(Mmax)) { Mmax = M; zMmax = zb; }
      if (zb - ultimo >= 0.1 - 1e-9 || k === n - 1) { zs.push(zb); Ms.push(M); ps.push(pb); ultimo = zb; }
    }
    aplica(z1);
  }
  return { Mmax: Math.abs(Mmax), zMmax, Vmax, zs, Ms, ps };
}

/**
 * Presión neta (activa + agua − pasiva/conFS) de un perfil a la profundidad z, interpolada
 * entre los puntos del perfil. La pasiva empieza justo en el fondo: por encima no se reparte
 * su salto (la cohesión da pasiva desde la superficie del intradós).
 */
const netaDe = (P, conFS = 1) => {
  const act = i => P.pa[i] + P.uw[i], pas = i => (i >= P.iH ? P.pp[i] / conFS : 0);
  const zH = P.iH * DZ;
  return z => {
    const t = Math.min(Math.max(z / DZ, 0), P.n - 1), i = Math.floor(t), f = t - i;
    if (i >= P.n - 1) return act(P.n - 1) - pas(P.n - 1);
    const a = act(i) * (1 - f) + act(i + 1) * f;
    return z < zH - 1e-9 ? a : a - (pas(i) * (1 - f) + pas(i + 1) * f);
  };
};

/**
 * ∫ arr(z)·(α + β·z) dz entre z0 y z1, con arr lineal entre los puntos del perfil
 * (trapecios exactos para una carga lineal por un brazo lineal).
 */
function integra(P, arr, z0, z1, alfa = 1, beta = 0) {
  if (!(z1 > z0)) return 0;
  const en = z => { const t = Math.min(z / DZ, P.n - 1), i = Math.min(Math.floor(t), P.n - 2), f = t - i; return arr[i] * (1 - f) + arr[i + 1] * f; };
  let s = 0;
  for (let i = Math.floor(z0 / DZ + 1e-9); i * DZ < z1 - 1e-12 && i < P.n - 1; i++) {
    const za = Math.max(i * DZ, z0), zb = Math.min((i + 1) * DZ, z1), h = zb - za;
    if (!(h > 0)) continue;
    /* en el primer tramo de la pasiva, su valor en el fondo (no el de encima) */
    const fa = Math.abs(za - i * DZ) < 1e-12 ? arr[i] : en(za), fb = Math.abs(zb - (i + 1) * DZ) < 1e-12 ? arr[i + 1] : en(zb);
    const wa = alfa + beta * za, wb = alfa + beta * zb;
    s += h / 6 * (fa * (2 * wa + wb) + fb * (wa + 2 * wb));
  }
  return s;
}

/* ---------- los tres análisis ---------- */
/**
 * Voladizo: punto de giro con Mres/Mvol = FS (momentos respecto de él, con las presiones
 * integradas por trapecios) y alargamiento del pie por cortantes.
 */
export function voladizoGEO5(P, inp) {
  const zH = P.iH * DZ, FS = inp.FS > 0 ? inp.FS : 1;
  const act = P.uw.some(v => v > 0) ? Float64Array.from(P.pa, (v, i) => v + P.uw[i]) : P.pa;
  /* g(zR) = Mres/FS − Mvol respecto del punto zR */
  const g = zR => integra(P, P.pp, zH, zR, zR, -1) / FS - integra(P, act, 0, zR, zR, -1);
  const Dmax = Math.min(inp.Dmax, (P.n - 2) * DZ - zH);
  if (g(zH + Dmax) < 0) return null;
  /* como en el cálculo general, el último cambio de signo es el equilibrio con sentido físico */
  const paso = Dmax / 400;
  let lo = null, hi = null, ant = g(zH + 0.02);
  for (let D = 0.02 + paso; D <= Dmax + 1e-9; D += paso) {
    const v = g(zH + D);
    if (ant < 0 && v >= 0) { lo = D - paso; hi = D; }
    ant = v;
  }
  if (lo === null) { lo = 0.02; hi = 0.05; }
  else for (let k = 0; k < 45; k++) { const m = (lo + hi) / 2; g(zH + m) < 0 ? lo = m : hi = m; }
  const D0 = hi, zR = zH + D0;
  /* cortante en el punto de giro: lo que falta lo da la contrapresión de debajo */
  const C = Math.max(integra(P, P.pp, zH, zR) / FS - integra(P, act, 0, zR), 0);
  const dx = alargamiento(P, zR, C);
  const E = leyes(netaDe(P, FS), zR, [], []);
  E.reacciones = [];
  return { D0, dx, D: D0 + dx, zGiro: zR, C, E };
}

/**
 * Alargamiento Δx del pie por debajo de z0 para equilibrar la fuerza C con la
 * contrapresión: la pasiva entera detrás menos la activa delante (en el listado de GEO5,
 * Δx = 0,27 m con la pasiva sin reducir; con la reducida saldría el doble).
 */
function alargamiento(P, z0, C) {
  if (!(C > 0)) return 0;
  const c = i => Math.max((P.ppR ? P.ppR[i] : 0) - (P.paE ? P.paE[i] : 0) - P.uw[i], 0);
  const en = z => { const t = Math.min(z / DZ, P.n - 1), i = Math.min(Math.floor(t), P.n - 2), f = t - i; return c(i) * (1 - f) + c(i + 1) * f; };
  let acc = 0, z = z0;
  while (z < (P.n - 1) * DZ - 1e-9) {
    const zb = Math.min((Math.floor(z / DZ + 1e-9) + 1) * DZ, (P.n - 1) * DZ), h = zb - z;
    const ca = en(z), cb = en(zb), A = (ca + cb) / 2 * h;
    if (acc + A >= C) {
      /* dentro del tramo, con la contrapresión lineal: ca·t + (cb − ca)·t²/(2h) = lo que falta */
      const r = C - acc, k = (cb - ca) / (2 * h);
      const t = Math.abs(k) < 1e-12 ? r / Math.max(ca, 1e-9) : (-ca + Math.sqrt(Math.max(ca * ca + 4 * k * r, 0))) / (2 * k);
      return z + Math.min(Math.max(t, 0), h) - z0;
    }
    acc += A; z = zb;
  }
  return z - z0;
}

/** Punto de carga nula bajo el fondo (presión neta cero, interpolada entre los puntos del perfil). */
export function puntoNulo(P) {
  const neta = i => P.pa[i] + P.uw[i] - P.pp[i];
  for (let i = P.iH; i < P.n; i++) {
    if (neta(i) > 0) continue;
    if (i === P.iH) return i * DZ;
    const a = neta(i - 1), b = neta(i);
    return (i - 1 + a / (a - b)) * DZ;
  }
  return null;
}

/** Anclada con el pie empotrado: viga equivalente. */
export function empotradaGEO5(P, inp) {
  const zu = puntoNulo(P);
  if (zu === null) return null;
  const p = netaDe(P);
  const anc = inp.apoyos.map(a => a.z).filter(z => z < zu - 1e-6);
  if (!anc.length) return null;
  const r = reaccionesViga(p, zu, [...anc, zu]);
  const R = r[r.length - 1];                                 // reacción en u, carga de la viga inferior
  /* viga inferior: R·x + ∫ p(z)·(zu + x − z) dz = 0 respecto del pie */
  const f = x => { let s = R * x; const n = Math.max(Math.round(x / DZ), 1), dz = x / n; for (let k = 0; k < n; k++) { const z = zu + (k + 0.5) * dz; s += p(z) * (zu + x - z) * dz; } return s; };
  let lo = DZ, hi = DZ;
  while (f(hi) > 0 && zu + hi < (P.n - 2) * DZ) hi += 0.1;
  if (f(hi) > 0) return null;
  lo = Math.max(hi - 0.1, DZ);
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; f(m) > 0 ? lo = m : hi = m; }
  const x = hi, zt = zu + x;
  /* cortante en el pie: la fuerza concentrada que equilibra la contrapresión de Δx */
  let Vt = R;
  const n = Math.max(Math.round(x / DZ), 1), dz = x / n;
  for (let k = 0; k < n; k++) Vt += p(zu + (k + 0.5) * dz) * dz;
  const C = Math.max(-Vt, 0);
  const dx = alargamiento(P, zt, C);
  const E = leyes(p, zt, anc, r.slice(0, -1));
  E.reacciones = anc.map((z, k) => ({ z, R: r[k], tipo: (inp.apoyos.find(a => Math.abs(a.z - z) < 1e-6) || {}).tipo }));
  return { u: zu - inp.H, x, dx, D: zt + dx - inp.H, zt, R, C, E };
}

/**
 * Anclada con el pie apoyado (articulado): viga continua con los anclajes y un apoyo en el
 * pie, que baja desde el punto de carga nula de 0,10 en 0,10 m hasta que su reacción se
 * anula (M = 0 y T = 0 en el pie). Si ya en el primer paso el pie empuja en vez de sujetar
 * (un puntal en el fondo con la pantalla en voladizo por encima), GEO5 se queda ahí, con el
 * pie 0,10 m por debajo de u y su reacción como apoyo: así sale en su listado.
 */
export function apoyadaGEO5(P, inp) {
  const zu = puntoNulo(P);
  if (zu === null) return null;
  const p = netaDe(P);
  const anc = inp.apoyos.map(a => a.z).filter(z => z < zu - 1e-6);
  if (!anc.length) return null;
  const Rpie = zt => { const r = reaccionesViga(p, zt, [...anc, zt]); return r[r.length - 1]; };
  const paso = 0.1, zMax = (P.n - 2) * DZ;
  let lo = zu, hi = zu + paso;
  while (hi < zMax && Rpie(hi) > 0) { lo = hi; hi += paso; }
  if (Rpie(hi) > 0) return null;
  if (lo > zu) for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; Rpie(m) > 0 ? lo = m : hi = m; }
  const zt = hi;
  const r = reaccionesViga(p, zt, [...anc, zt]);
  const E = leyes(p, zt, [...anc, zt], r);
  E.reacciones = anc.map((z, k) => ({ z, R: r[k], tipo: (inp.apoyos.find(a => Math.abs(a.z - z) < 1e-6) || {}).tipo }));
  return { u: zu - inp.H, x: zt - zu, dx: 0, D: zt - inp.H, zt, R: r[r.length - 1], E };
}

/** El análisis que toca según haya apoyos y el tipo de pie. */
export function analizarGEO5(P, inp) {
  if (!inp.apoyos.length) return voladizoGEO5(P, inp);
  /* en las ancladas el FS no interviene (solo el coeficiente de reducción de la pasiva) */
  const inp1 = { ...inp, FS: 1 };
  return inp.geo5.pie === 'apoyado' ? apoyadaGEO5(P, inp1) : empotradaGEO5(P, inp1);
}

/* perfil de un elemento discreto: bajo el fondo, todas las presiones por el ancho eficaz */
export function perfilDiscreto(P, f) {
  const esc = a => a && Float64Array.from(a, (v, i) => (i > P.iH ? v * f : v));
  return { ...P, pa: esc(P.pa), pp: esc(P.pp), uw: esc(P.uw), ppR: esc(P.ppR), paE: esc(P.paE) };
}

/** Análisis de una fase con los criterios de GEO5 (la misma forma que analizarFase). */
export function analizarFaseGEO5(inp, estratos, fase, sadmT, sadmC, P) {
  const A = analizarGEO5(P, inp);
  if (!A) return { fase, P, ok: false };
  const E = aValorDeCalculo(A.E, inp.gAccion);
  const L = inp.H + A.D;
  const tab = {
    D0: A.D0 != null ? A.D0 : A.zt - inp.H, D: A.D, L, E, Deq: A.D, Dmin: 0, rigeMin: false,
    Wreq: 1000 * E.Mmax / sadmT,
    hin: hincabilidad(inp, estratos, P, L, 2.4, 0.015),
    geo5: { u: A.u, x: A.x, dx: A.dx, zGiro: A.zGiro, C: A.C, R: A.R, metodo: !inp.apoyos.length ? 'voladizo' : inp.geo5.pie },
  };
  tab.cand = PERFILES.filter(t => capacidad(t, inp.grado, sadmT, inp.gM).M >= E.Mmax).sort((a, b) => a.peso - b.peso);
  /* carriles y perfiles: bajo el fondo, las presiones por el coeficiente de reducción
     que GEO5 calcula con el ancho del patín y la separación */
  const carriles = discretosDe(inp.familia).map(c => {
    const fDe = s => coefZanjaGEO5(c.b / 1000, s);
    const out = separacionDiscreto(c, inp, sadmC, s => analizarGEO5(perfilDiscreto(P, fDe(s)), inp), fDe);
    if (!out) return { c, viable: false };
    const hin = hincabilidad(inp, estratos, P, out.L, (2 * c.h + 2 * c.b) / 1000, c.A / 1e4);
    const nud = Math.ceil(inp.Lm / out.s) + 1;
    return { c, viable: true, ...out, hin, nCarr: nud, kgTot: nud * out.L * c.kg };
  });
  return { fase, P, ok: true, tab, carriles, pH: P.pa[P.iH] + P.uw[P.iH] };
}

/** La hinca que da GEO5 con un FS dado (para la verificación de una longitud). */
export function hincaConFS(P, inp, FS) {
  const A = analizarGEO5(P, { ...inp, FS });
  return A ? A.D : null;
}

