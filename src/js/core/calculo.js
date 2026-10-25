/* ============================================================
   HINCA Suite · Núcleo de cálculo
   ------------------------------------------------------------
   Todo el motor trabaja sobre un objeto "modelo" (ver proyecto.js).
   No depende del DOM: se puede ejecutar en Node para pruebas.
   ============================================================ */
import { PERFILES, GRADO_POR_FY, perfilPorNombre,
         discretosDe, discretoPorNombre } from './catalogos.js';
import { calcularTirantes, kranz } from './anclaje.js';
import { calcularCodales } from './codal.js';
import { calcularAtado } from './atado.js';

export const GW = 9.81;      // peso específico del agua (kN/m³)
export const DZ = 0.02;      // paso de integración (m)
const rad = g => g * Math.PI / 180;

/* ---------- coeficientes de empuje ---------- */
export const KaR = p => Math.pow(Math.tan(Math.PI/4 - rad(p)/2), 2);
export const KpR = p => Math.pow(Math.tan(Math.PI/4 + rad(p)/2), 2);

/** Coulomb activo, muro vertical; terreno horizontal o en talud indefinido de
 *  ángulo beta (Müller-Breslau). Un talud no puede ser más empinado que el
 *  rozamiento del suelo: se limita a φ − 1º y el cálculo avisa aparte. */
export function KaCo(phi, delta, beta = 0) {
  if (phi <= 0) return 1;
  const r = rad(phi), d = rad(Math.min(delta, phi)), b = rad(Math.min(Math.max(beta, 0), Math.max(phi - 1, 0)));
  const s = Math.sqrt(Math.sin(r + d) * Math.sin(r - b) / (Math.cos(d) * Math.cos(b)));
  return Math.cos(r) ** 2 / (Math.cos(d) * Math.pow(1 + s, 2));
}

/* ---------- forma del terreno del trasdós ----------
   1 horizontal      · como hasta ahora
   2 talud           · sube desde la coronación con ángulo β, sin fin
   3 talud-meseta    · sube con β hasta una altura ht y luego es horizontal
   4 berma-talud     · una berma horizontal de ancho b, luego el talud
                       hasta ht y después horizontal
   El intradós —el fondo de la excavación— es siempre horizontal. */
export const FORMAS_TERRENO = ['horizontal', 'talud', 'talud-meseta', 'berma-talud'];

export function terrenoDe(geom) {
  const t = (geom && geom.terreno) || {};
  const forma = FORMAS_TERRENO.includes(t.forma) ? t.forma : 'horizontal';
  return { forma, beta: Math.min(Math.max(+t.beta || 0, 0), 60),
           ht: Math.max(+t.ht || 0, 0), b: Math.max(+t.b || 0, 0) };
}

/** Altura del terreno sobre la coronación a una distancia d detrás del muro. */
export function alturaTerreno(T, d) {
  if (!T || T.forma === 'horizontal' || !(d > 0) || !(T.beta > 0)) return 0;
  const tb = Math.tan(rad(T.beta));
  if (T.forma === 'talud') return d * tb;
  const x = T.forma === 'berma-talud' ? d - T.b : d;
  return x <= 0 ? 0 : Math.min(x * tb, T.ht);
}

/**
 * Sobrecarga equivalente que el terreno por encima de la coronación —un talud
 * limitado, con o sin berma— transmite a la profundidad z. Es el método de
 * las bandas de sobrecarga (el de GEO5, de la ČSN 73 0037): cada escalón de
 * carga que empieza a una distancia x actúa sobre el muro por debajo de la
 * línea trazada desde su borde con el ángulo φ y entero por debajo de la
 * trazada con el de la cuña activa, 45 + φ/2; entre las dos, en proporción.
 * Una carga uniforme pegada al muro da exactamente q; un talud muy alto da
 * del orden de Coulomb con su β (algo menos junto a la coronación, porque
 * Coulomb mayora también la sobrecarga q; casi igual en profundidad). Con
 * φ = 0 (corto plazo) las dos líneas se juntan en la de 45º.
 * @returns {number} kPa, a multiplicar por el coeficiente de empuje
 */
export function sobrecargaTerreno(T, gT, z, phi) {
  if (!T || (T.forma !== 'talud-meseta' && T.forma !== 'berma-talud') || !(T.beta > 0) || !(T.ht > 0) || !(z > 0)) return 0;
  const tb = Math.tan(rad(T.beta));
  const x0 = T.forma === 'berma-talud' ? T.b : 0, x1 = x0 + T.ht / tb;
  const tTh = Math.tan(rad(45 + phi / 2)), tPh = phi > 0 ? Math.tan(rad(phi)) : tTh;
  const N = 120, dx = (x1 - x0) / N;
  let s = 0;
  for (let k = 0; k < N; k++) {
    const x = x0 + (k + 0.5) * dx;
    const za = x * tPh, zb = x * tTh;            // empieza a notarse · se nota entero
    const f = z >= zb ? 1 : z <= za ? 0 : (z - za) / (zb - za);
    s += f * dx;
  }
  return gT * tb * s;
}
/** Coulomb pasivo con δ limitado a φ/3 y tope en 1,5·Kp(Rankine). */
export function KpCo(phi, delta) {
  if (phi <= 0) return 1;
  const r = rad(phi), d = rad(Math.min(delta, phi / 3));
  const s = Math.sqrt(Math.sin(r + d) * Math.sin(r) / Math.cos(d));
  const K = Math.cos(r) ** 2 / (Math.cos(d) * Math.pow(1 - s, 2));
  return Math.min(K, 1.5 * KpR(phi));
}

export function estratoEn(estratos, z) {
  let a = 0;
  for (const s of estratos) { if (z < a + s.e) return s; a += s.e; }
  return estratos[estratos.length - 1];
}

/* ============================================================
   1 · Diagrama de empujes
   fase: 'CP' corto plazo (cohesivos en totales con cu)
         'LP' largo plazo (todo en efectivas)
   ============================================================ */
export function perfilEmpujes(inp, estratos, fase) {
  const Zmax = inp.H + inp.Dmax, n = Math.ceil(Zmax / DZ) + 1, iH = Math.round(inp.H / DZ);
  const zwT = inp.nfT, zwI = inp.H + inp.nfI;
  const pa = new Float64Array(n), pp = new Float64Array(n), uw = new Float64Array(n),
        svR = new Float64Array(n), svE = new Float64Array(n),
        stR = new Float64Array(n), stE = new Float64Array(n);
  let sigT = inp.q, sigE = 0;
  for (let i = 0; i < n; i++) {
    const z = i * DZ;
    if (i > 0) {
      const zm = z - DZ / 2, L = estratoEn(estratos, zm);
      sigT += (zm > zwT ? L.gs : L.g) * DZ;
      if (i > iH) sigE += (zm > zwI ? L.gs : L.g) * DZ;
    }
    const uR = z > zwT ? GW * (z - zwT) : 0;
    const uI = z > zwI ? GW * (z - zwI) : 0;
    svR[i] = Math.max(sigT - uR, 0);
    svE[i] = i >= iH ? Math.max(sigE - uI, 0) : 0;
    stR[i] = sigT; stE[i] = i >= iH ? sigE : 0;

    const L = estratoEn(estratos, z);
    const und = (fase === 'CP' && L.dr === 'coh' && L.cu > 0);
    /* el terreno por encima de la coronación (talud limitado o con berma) */
    const T = inp.terreno, gT = inp.gT || 0;
    if (und) {
      const K = 2 * L.cu * Math.sqrt(1 + inp.alfa);       // adherencia a = α·cu
      /* un talud indefinido, sin drenaje: el terreno de encima dentro de la
         cuña de 45º pesa entero, γ·z·tanβ */
      const dq = T && T.forma === 'talud' ? gT * z * Math.tan(rad(T.beta)) : sobrecargaTerreno(T, gT, z, 0);
      pa[i] = Math.max(sigT + dq - K, 0);
      if (inp.optMin) pa[i] = Math.max(pa[i], 0.25 * (sigT + dq));
      pp[i] = i >= iH ? sigE + K : 0;
      uw[i] = 0;                                          // tensiones totales
    } else {
      const ka = KaCo(L.phi, L.phi * L.dd, T && T.forma === 'talud' ? T.beta : 0), kp = KpCo(L.phi, L.phi * L.dd);
      const dq = sobrecargaTerreno(T, gT, z, L.phi);
      pa[i] = Math.max(ka * (svR[i] + dq) - 2 * L.c * Math.sqrt(ka), 0);
      if (inp.optMin && L.dr === 'coh') pa[i] = Math.max(pa[i], 0.25 * (svR[i] + dq));
      pp[i] = i >= iH ? kp * svE[i] + 2 * L.c * Math.sqrt(kp) : 0;
      uw[i] = Math.max(uR - uI, 0);
    }
  }
  if (inp.optGrieta) {                                     // grieta de tracción con agua
    let i0 = 0; while (i0 < n && pa[i0] <= 0.01) i0++;
    for (let i = 0; i < i0; i++) pa[i] = Math.max(pa[i], GW * i * DZ);
  }
  return { n, iH, pa, pp, uw, svR, svE, stR, stE, fase };
}

/* ============================================================
   2 · Empotramiento por equilibrio límite
   Sin apoyos  → momentos respecto de la punta, +20 % (Blum).
   Con apoyos  → momentos respecto del apoyo más bajo, +10 %.
   ============================================================ */
function pivote(inp, D) {
  return inp.apoyos.length ? inp.apoyos[inp.apoyos.length - 1].z : inp.H + D;
}
export function momentos(P, inp, D, f) {
  const iT = Math.min(Math.round((inp.H + D) / DZ), P.n - 1);
  const anc = inp.apoyos.length > 0, zp = pivote(inp, D);
  let Md = 0, Mr = 0;
  for (let i = 0; i <= iT; i++) {
    const z = i * DZ, br = anc ? (z - zp) : (zp - z);
    Md += (P.pa[i] + P.uw[i]) * DZ * br;
    if (i >= P.iH) Mr += P.pp[i] * f * DZ * br;
  }
  return { Md, Mr };
}
export function resolverD(P, inp, f) {
  const g = D => { const m = momentos(P, inp, D, f); return m.Mr - inp.FS * m.Md; };
  if (g(inp.Dmax) < 0) return null;
  /* Con apoyos, g(D) puede cambiar de signo más de una vez: hay que quedarse con el
     ÚLTIMO cambio de signo, que es el equilibrio con sentido físico. */
  const paso = inp.Dmax / 400;
  let lo = null, hi = null, ant = g(0.02);
  for (let D = 0.02 + paso; D <= inp.Dmax + 1e-9; D += paso) {
    const v = g(D);
    if (ant < 0 && v >= 0) { lo = D - paso; hi = D; }
    ant = v;
  }
  if (lo === null) return 0.05;               // estable sin empotramiento: rige el mínimo
  for (let k = 0; k < 45; k++) { const mid = (lo + hi) / 2; g(mid) < 0 ? lo = mid : hi = mid; }
  return hi;
}
export const factorSobreempotramiento = inp => inp.apoyos.length ? 1.10 : 1.20;

/**
 * Lleva los esfuerzos al valor DE CÁLCULO.
 *
 * El equilibrio se resuelve dividiendo el empuje pasivo por gG·gR, que es
 * equivalente a mayorar la acción por gG y minorar la resistencia por gR.
 * Pero los esfuerzos que salen de esa integración son los de cálculo
 * divididos por gG, porque la acción no se mayoró explícitamente. Para
 * compararlos con una resistencia de cálculo (W·fy/gM) hay que devolverles
 * ese factor. Con factor de seguridad global gG = 1 y no cambia nada.
 *
 * Los movimientos no se tocan: son de servicio.
 */
export function aValorDeCalculo(E, g) {
  if (!E || !(g > 0) || Math.abs(g - 1) < 1e-9) return E;
  E.Mmax *= g;
  if (Array.isArray(E.Ms)) E.Ms = E.Ms.map(x => x * g);
  if (Array.isArray(E.ps)) E.ps = E.ps.map(x => x * g);
  if (Array.isArray(E.reacciones)) E.reacciones = E.reacciones.map(r => ({ ...r, R: r.R * g }));
  return E;
}

/* ---------- leyes de esfuerzos en voladizo (integración directa) ---------- */
export function esfuerzosVoladizo(P, inp, D0, f) {
  const iT = Math.min(Math.round((inp.H + D0) / DZ), P.n - 1);
  const net = new Float64Array(iT + 1);
  for (let i = 0; i <= iT; i++) net[i] = (P.pa[i] + P.uw[i]) - (i >= P.iH ? P.pp[i] * f / inp.FS : 0);
  let V = 0, M = 0, Mmax = 0, zMmax = 0;
  const zs = [], Ms = [], ps = [];
  for (let i = 0; i <= iT; i++) {
    M += V * DZ; V += net[i] * DZ;
    if (Math.abs(M) > Math.abs(Mmax)) { Mmax = M; zMmax = i * DZ; }
    if (i % 5 === 0 || i === iT) { zs.push(i * DZ); Ms.push(M); ps.push(net[i]); }
  }
  return { Mmax: Math.abs(Mmax), zMmax, zs, Ms, ps, reacciones: [] };
}

/* ============================================================
   3 · Viga sobre apoyo elástico (Winkler) con apoyos múltiples
   Muelles elastoplásticos bajo el fondo + codales/anclajes como
   muelles de gran rigidez a las cotas indicadas.
   fsPasivo = FS aplicado al pasivo (1 para servicio, FS para ELU).
   ============================================================ */
function gauss(K, F) {
  const n = F.length;
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(K[r][i]) > Math.abs(K[p][i])) p = r;
    if (p !== i) { const t = K[p]; K[p] = K[i]; K[i] = t; const v = F[p]; F[p] = F[i]; F[i] = v; }
    const d = K[i][i]; if (Math.abs(d) < 1e-12) continue;
    for (let r = i + 1; r < n; r++) {
      const fa = K[r][i] / d; if (!fa) continue;
      for (let c = i; c < n; c++) K[r][c] -= fa * K[i][c];
      F[r] -= fa * F[i];
    }
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let sm = F[i];
    for (let c = i + 1; c < n; c++) sm -= K[i][c] * x[c];
    x[i] = Math.abs(K[i][i]) > 1e-12 ? sm / K[i][i] : 0;
  }
  return x;
}

export function winkler(inp, estratos, P, D, EI, fsPasivo = 1, fAncho = 1) {
  const L = inp.H + D, N1 = 30, N2 = 54, N = N1 + N2, nn = N + 1, nd = 2 * nn;
  const zn = new Float64Array(nn), le = new Float64Array(N);
  for (let i = 0; i <= N1; i++) zn[i] = inp.H * i / N1;
  for (let i = 1; i <= N2; i++) zn[N1 + i] = inp.H + D * i / N2;
  for (let el = 0; el < N; el++) le[el] = zn[el + 1] - zn[el];

  const trib = new Float64Array(nn), tribK = new Float64Array(nn), p0 = new Float64Array(nn),
        pmin = new Float64Array(nn), pmax = new Float64Array(nn), kk = new Float64Array(nn),
        mu = new Array(nn).fill(false), kap = new Float64Array(nn);

  for (let i = 0; i < nn; i++) {
    const z = zn[i], idx = Math.min(Math.round(z / DZ), P.n - 1), Lz = estratoEn(estratos, z);
    const tL = i > 0 ? le[i - 1] / 2 : 0, tR = i < N ? le[i] / 2 : 0;
    trib[i] = tL + tR; tribK[i] = (i === N1) ? tR : trib[i];
    const paB = P.pa[idx] + P.uw[idx];
    if (i < N1) { p0[i] = paB; pmin[i] = paB; pmax[i] = paB; kk[i] = 0; }
    else {
      const und = (P.fase === 'CP' && Lz.dr === 'coh' && Lz.cu > 0);
      const K0 = Math.max(1 - Math.sin(rad(Lz.phi)), 0.3);
      const uI = Math.max(0, z - (inp.H + inp.nfI)) * GW;
      const ka = KaCo(Lz.phi, Lz.phi * Lz.dd), kp = KpCo(Lz.phi, Lz.phi * Lz.dd);
      let p0F, paF, ppB;
      if (und) {
        /* con la misma adherencia a = α·cu que el activo y el pasivo del diagrama */
        const K2 = 2 * Lz.cu * Math.sqrt(1 + inp.alfa);
        p0F = 0.6 * P.stE[idx]; paF = Math.max(P.stE[idx] - K2, 0); ppB = P.stR[idx] + K2;
      }
      else {
        p0F = K0 * P.svE[idx] + uI;
        paF = Math.max(ka * P.svE[idx] - 2 * Lz.c * Math.sqrt(ka), 0) + uI;
        ppB = kp * P.svR[idx] + 2 * Lz.c * Math.sqrt(kp);
      }
      /* fAncho = ancho eficaz del pasivo dividido por la separación entre perfiles
         (1 para pantalla continua, mín(3·b, s)/s para perfiles discretos). */
      p0[i] = paB - Math.min(p0F * fAncho, paB);
      pmin[i] = paB - P.pp[idx] * fAncho / fsPasivo;        // tope del pasivo del intradós
      pmax[i] = Math.max(ppB * fAncho / fsPasivo - paF, p0[i]); // tope del pasivo del trasdós
      kk[i] = (Lz.kh || 10000) * fAncho;
      mu[i] = true;
    }
  }
  /* apoyos: se asignan al nodo más próximo. Codales y anclajes son unilaterales
     (sólo pueden retener la pantalla, nunca tirar de ella hacia la excavación):
     si la reacción resulta negativa el apoyo se libera y se vuelve a resolver. */
  const apoyos = inp.apoyos.map(a => {
    let ia = 0, dm = 1e9;
    for (let i = 0; i < nn; i++) { const d2 = Math.abs(zn[i] - a.z); if (d2 < dm) { dm = d2; ia = i; } }
    return { ...a, nodo: ia, zReal: zn[ia], activo: true };
  });
  const cargarApoyos = () => { kap.fill(0); apoyos.forEach(a => { if (a.activo) kap[a.nodo] += a.k; }); };
  cargarApoyos();

  const y = new Float64Array(nn);
  let conv = false, its = 0;
  for (let it = 0; it < 80; it++) {
    its = it + 1;
    const K = Array.from({ length: nd }, () => new Float64Array(nd)), F = new Float64Array(nd);
    for (let el = 0; el < N; el++) {
      const h = le[el], e = EI / (h * h * h);
      const ke = [[12*e, 6*h*e, -12*e, 6*h*e], [6*h*e, 4*h*h*e, -6*h*e, 2*h*h*e],
                  [-12*e, -6*h*e, 12*e, -6*h*e], [6*h*e, 2*h*h*e, -6*h*e, 4*h*h*e]];
      const d = [2*el, 2*el+1, 2*el+2, 2*el+3];
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) K[d[a]][d[b]] += ke[a][b];
    }
    for (let i = 0; i < nn; i++) {
      let pe, kt;
      if (!mu[i]) { pe = p0[i]; kt = 0; }
      else {
        pe = p0[i] - kk[i] * y[i]; kt = kk[i];
        if (pe < pmin[i]) { pe = pmin[i]; kt = 0.02 * kk[i]; }
        else if (pe > pmax[i]) { pe = pmax[i]; kt = 0.02 * kk[i]; }
      }
      K[2*i][2*i] += kt * tribK[i] + kap[i];
      F[2*i] += pe * trib[i] + kt * y[i] * tribK[i];
    }
    const u = gauss(K, F);
    let dmax = 0;
    for (let i = 0; i < nn; i++) { const yn = 0.4 * y[i] + 0.6 * u[2*i]; dmax = Math.max(dmax, Math.abs(yn - y[i])); y[i] = yn; }
    if (dmax < 1e-7) {
      let cambio = false;
      apoyos.forEach(a => {
        const act = y[a.nodo] > 1e-9;                 // sólo trabaja si la pantalla empuja contra él
        if (act !== a.activo) { a.activo = act; cambio = true; }
      });
      if (!cambio) { conv = true; break; }
      cargarApoyos();
    }
  }

  /* presión neta convergida y reacciones de los apoyos */
  const pe = new Float64Array(nn), reac = new Float64Array(nn);
  let nPl = 0, nMu = 0;
  for (let i = 0; i < nn; i++) {
    if (!mu[i]) pe[i] = p0[i];
    else {
      pe[i] = Math.min(Math.max(p0[i] - kk[i] * y[i], pmin[i]), pmax[i]);
      nMu++; if (p0[i] - kk[i] * y[i] < pmin[i]) nPl++;
    }
    reac[i] = kap[i] * y[i];
  }
  /* si varios apoyos comparten nodo, la reacción se reparte en proporción a su rigidez */
  apoyos.forEach(a => {
    const kTot = apoyos.filter(b => b.nodo === a.nodo && b.activo).reduce((x, b) => x + b.k, 0) || 1;
    a.R = a.activo ? Math.max(reac[a.nodo], 0) * (a.k / kTot) : 0;
  });

  /* leyes de cortante y momento por integración */
  let V = 0, M = 0, Mmax = 0, zMmax = 0;
  const zs = [], Ms = [], ps = [], v = [];
  for (let i = 0; i < nn; i++) {
    if (i > 0) M += V * le[i - 1];
    V -= reac[i];
    V += pe[i] * trib[i];
    if (Math.abs(M) > Math.abs(Mmax)) { Mmax = M; zMmax = zn[i]; }
    zs.push(zn[i]); Ms.push(M); ps.push(pe[i]); v.push(y[i] * 1000);
  }
  let vMax = 0, zvMax = 0;
  for (let i = 0; i < nn; i++) if (Math.abs(v[i]) > Math.abs(vMax)) { vMax = v[i]; zvMax = zn[i]; }

  return {
    z: zs, v, zs, Ms, ps, L,
    vHead: v[0], vMax, zMax: zvMax,
    Mmax: Math.abs(Mmax), zMmax,
    reacciones: apoyos.map(a => ({ z: a.zReal, tipo: a.tipo, R: a.R, activo: a.activo })),
    plast: nMu ? nPl / nMu : 0, conv, its, Vfin: V,
    /* el modelo elastoplástico pierde representatividad cuando casi todo el
       empotramiento ha plastificado o el movimiento es desproporcionado */
    fiable: (nMu ? nPl / nMu : 0) <= 0.60 && Math.abs(vMax) / 1000 <= 0.02 * inp.H && conv,
  };
}

/* ---------- reparto de cargas entre apoyos por áreas tributarias ----------
   Método simple de las bielas: cada apoyo recoge el empuje comprendido entre
   los puntos medios de los vanos contiguos; el tramo inferior llega al fondo
   de excavación. Es el reparto que se emplea habitualmente para dimensionar
   codales y vigas riostras en excavaciones apuntaladas por fases. */
export function repartoTributario(P, inp) {
  const ap = inp.apoyos;
  if (!ap.length) return [];
  const lim = [0];
  for (let i = 0; i < ap.length - 1; i++) lim.push((ap[i].z + ap[i + 1].z) / 2);
  lim.push(inp.H);
  return ap.map((a, i) => {
    const i1 = Math.round(lim[i] / DZ), i2 = Math.min(Math.round(lim[i + 1] / DZ), P.n - 1);
    let R = 0;
    for (let k = i1; k <= i2; k++) R += (P.pa[k] + P.uw[k]) * DZ;
    return { z: a.z, tipo: a.tipo, R, desde: lim[i], hasta: lim[i + 1] };
  });
}

/* ============================================================
   4 · Estabilidad global · Bishop simplificado
   Superficies circulares que pasan por debajo de la punta.
   ============================================================ */
export function bishopFS(inp, estratos, P, xc, yc, R, ns) {
  const H = inp.H;
  const a = R*R - yc*yc;                if (a <= 0) return null;
  const b2 = R*R - (yc+H)*(yc+H);       if (b2 <= 0) return null;
  const x1 = xc - Math.sqrt(a), x2 = xc + Math.sqrt(b2);
  if (!(x1 < -0.05) || !(x2 > 0.05)) return null;
  const bw = (x2 - x1) / ns; if (bw <= 0) return null;
  const sl = [];
  for (let k = 0; k < ns; k++) {
    const x = x1 + bw * (k + 0.5), dx = x - xc, s2 = R*R - dx*dx;
    if (s2 <= 0) return null;
    const yb = yc - Math.sqrt(s2), ysup = x < 0 ? 0 : -H, zb = -yb;
    if (ysup - yb <= 0.01) continue;
    const idx = Math.min(Math.max(Math.round(zb / DZ), 0), P.n - 1);
    /* detrás del muro, el terreno por encima de la coronación pesa sobre la
       rebanada (su resistencia no se cuenta: del lado de la seguridad) */
    const W = bw * (x < 0 ? P.stR[idx] + (inp.gT || 0) * alturaTerreno(inp.terreno, -x) : P.stE[idx]);
    const Lz = estratoEn(estratos, zb);
    const und = (P.fase === 'CP' && Lz.dr === 'coh' && Lz.cu > 0);
    const c = und ? Lz.cu : Lz.c, ph = und ? 0 : Lz.phi;
    const zw = x < 0 ? inp.nfT : inp.H + inp.nfI;
    const u = und ? 0 : Math.max(0, zb - zw) * GW;
    // α positivo cuando la base desciende en el sentido del deslizamiento (giro antihorario)
    const sa = -dx / R, ca = Math.sqrt(Math.max(1 - sa*sa, 1e-6));
    if (ca < 0.18) continue;
    sl.push({ b: bw, W, c, tp: Math.tan(rad(ph)), u, sa, ca });
  }
  if (sl.length < 6) return null;
  let mot = 0; sl.forEach(q => mot += q.W * q.sa);
  if (mot <= 0.1) return null;
  let FS = 1.5;
  for (let it = 0; it < 40; it++) {
    let res = 0;
    for (const q of sl) {
      const ma = Math.max(q.ca + q.sa * q.tp / FS, 0.20);
      res += (q.c * q.b + (q.W - q.u * q.b) * q.tp) / ma;
    }
    const nf = res / mot;
    if (Math.abs(nf - FS) < 1e-4) { FS = nf; break; }
    FS = 0.5 * FS + 0.5 * nf;
    if (FS > 25 || FS < 0.05) return null;
  }
  return { FS, xc, yc, R, x1, x2 };
}
export function estabilidadGlobal(inp, estratos, P, D) {
  const H = Math.max(inp.H, 1), toe = inp.H + D;
  let best = null; const todos = [];
  for (let ix = -9; ix <= 9; ix++) {
    const xc = ix * H / 4;
    for (let iy = 1; iy <= 13; iy++) {
      const yc = iy * H / 5;
      const Rmin = Math.sqrt(xc*xc + (yc+toe)*(yc+toe));
      for (let ir = 0; ir < 7; ir++) {
        const r = bishopFS(inp, estratos, P, xc, yc, Rmin * (1 + 0.05*ir) + 0.05, 40);
        if (!r) continue;
        todos.push(r);
        if (!best || r.FS < best.FS) best = r;
      }
    }
  }
  if (!best) return null;
  todos.sort((a, b) => a.FS - b.FS);
  return { crit: best, otros: todos.slice(1, 4), n: todos.length };
}

/* ============================================================
   5 · Hincabilidad
   ============================================================ */
export function hincabilidad(inp, estratos, P, L, perim, areaPunta) {
  const iT = Math.min(Math.round(L / DZ), P.n - 1);
  let Rs = 0;
  for (let i = 0; i <= iT; i++) {
    const Lz = estratoEn(estratos, i * DZ);
    let qs;
    if (Lz.N > 0) qs = Math.min(2 * Lz.N, 100);                       // Meyerhof qs ≈ 2N (kPa)
    else if (Lz.dr === 'coh') qs = Math.min(0.5 * Lz.cu, 100);
    else qs = Math.min(0.7 * P.svR[i] * Math.tan(rad(2 * Lz.phi / 3)), 90);
    Rs += qs * perim * DZ;
  }
  const Lz = estratoEn(estratos, L);
  const qb = Lz.N > 0 ? Math.min(150 * Lz.N, 12000)
    : Math.min(Math.exp(Math.PI * Math.tan(rad(Lz.phi))) * KpR(Lz.phi) * P.svR[iT], 12000);
  return { Rs, Rb: qb * areaPunta, R: Rs + qb * areaPunta, Lz };
}
export function verdictoHinca(L) {
  const N = L.N || 0;
  if (/bolo|GP/i.test(L.n)) return ['mal', 'Bolos: riesgo de rechazo, preperforar'];
  if (N > 50) return ['mal', 'Muy difícil: preperforación o lanza de agua'];
  if (N > 30) return ['aviso', 'Difícil: martillo hidráulico'];
  if (N > 10) return ['ok', 'Media: vibrador de alta frecuencia'];
  return ['ok', 'Fácil: vibrador convencional'];
}

/* ============================================================
   6 · Capacidad de los perfiles
   ============================================================ */
/**
 * Momento resistente de una tablestaca. Si el catálogo da el momento para ese
 * acero, se usa —recoge lo que el fabricante sepa de su sección—, pero
 * reescalado al γM del proyecto: el del catálogo es admisible y viene calculado
 * con su propio coeficiente (t.gMcat, normalmente 1,5). Sin esto, cambiar γM no
 * movía nada con los perfiles de catálogo.
 */
export function capacidad(t, grado, sadmT, gM) {
  const m = t.M ? t.M[grado] : null;
  if (m == null) return { M: t.W * sadmT / 1000, catalogo: false };
  const f = gM > 0 ? (t.gMcat || 1.5) / gM : 1;
  return { M: m * f, catalogo: true, Mcat: m, gMcat: t.gMcat || 1.5, reescalado: Math.abs(f - 1) > 1e-9 };
}

/* ============================================================
   7 · Análisis de una fase completa
   ============================================================ */
export function analizarFase(inp, estratos, fase, sadmT, sadmC) {
  const P = perfilEmpujes(inp, estratos, fase);
  const D0 = resolverD(P, inp, 1);
  if (!D0) return { fase, P, ok: false };
  const k = factorSobreempotramiento(inp);
  /* Empotramiento mínimo constructivo: con apoyos bajos el equilibrio puede
     resolverse con una hinca ínfima que no es admisible en obra. */
  const Dmin = Math.max(0.20 * inp.H, 1.00);
  const Deq = k * D0;
  const D = Math.max(Deq, Dmin), L = inp.H + D;

  /* Esfuerzos: voladizo por integración (Blum); con apoyos, modelo de Winkler
     (CTE DB SE-C tabla 2.1 contempla expresamente el modelo de Winkler). */
  let E;
  if (inp.apoyos.length === 0) E = esfuerzosVoladizo(P, inp, D0, 1);
  else {
    const EIprov = 2.1 * 20000;                                  // rigidez de tanteo
    E = winkler(inp, estratos, P, D, EIprov, inp.FS);
  }
  aValorDeCalculo(E, inp.gAccion);

  const tab = {
    D0, D, L, E, Deq, Dmin, rigeMin: D > Deq + 1e-6,
    Wreq: 1000 * E.Mmax / sadmT,
    hin: hincabilidad(inp, estratos, P, L, 2.4, 0.015),
  };
  tab.cand = PERFILES.filter(t => capacidad(t, inp.grado, sadmT, inp.gM).M >= E.Mmax)
                     .sort((a, b) => a.peso - b.peso);

  /* Elementos hincados discretos: carriles o perfiles metálicos. Los dos se
     comportan igual —el terreno arquea entre ellos— y el catálogo los da con
     los mismos campos, así que el cálculo es el mismo. */
  const carriles = discretosDe(inp.familia).map(c => {
    const b = c.b / 1000;
    let s = 1.0, out = null;
    for (let it = 0; it < 24; it++) {
      const f = Math.min(3 * b, s) / s;
      const d0 = resolverD(P, inp, f);
      if (!d0) {
        /* Con esta separación el ancho eficaz del pasivo no da para
           equilibrar. Antes de descartar la sección hay que probarla más
           apretada: al juntar los elementos el pasivo eficaz crece hasta
           valer el de una pantalla continua. Solo si tampoco hay equilibrio
           en el mínimo constructivo de 0,30 m la sección no sirve. */
        if (s > 0.305) { s = Math.max(0.30, 0.5 * s); continue; }
        out = null; break;
      }
      const Ec = aValorDeCalculo(inp.apoyos.length === 0
        ? esfuerzosVoladizo(P, inp, d0, f)
        : winkler(inp, estratos, P, Math.max(k * d0, Math.max(0.2 * inp.H, 1)),
                  2.1 * c.Ix / Math.max(s, 0.3), inp.FS, f), inp.gAccion);
      const sN = Math.max(0.30, Math.min(inp.sMaxAdm, c.W * sadmC / (1000 * Ec.Mmax)));
      out = { s: sN, D: k * d0, L: inp.H + k * d0, M: Ec.Mmax * sN, Mm: Ec.Mmax, f, E: Ec };
      if (Math.abs(sN - s) < 0.005) { s = sN; break; }
      s = 0.5 * s + 0.5 * sN;
    }
    if (!out) return { c, viable: false };
    const hin = hincabilidad(inp, estratos, P, out.L, (2 * c.h + 2 * c.b) / 1000, c.A / 1e4);
    const nud = Math.ceil(inp.Lm / out.s) + 1;
    return { c, viable: true, ...out, hin, nCarr: nud, kgTot: nud * out.L * c.kg };
  });

  return { fase, P, ok: true, tab, carriles, pH: P.pa[P.iH] + P.uw[P.iH] };
}

/* ---------- altura libre máxima con una capacidad a flexión dada ---------- */
export function alturaMax(inp, estratos, Mcap, hayCoh, EI = 2.1 * 20000) {
  const fases = hayCoh ? ['CP', 'LP'] : ['LP'];
  const need = H => {
    const i2 = { ...inp, H, Dmax: Math.max(25, 5 * H),
      apoyos: inp.apoyos.filter(a => a.z < H * 0.95) };
    let peor = 0;
    for (const f of fases) {
      const P = perfilEmpujes(i2, estratos, f), d0 = resolverD(P, i2, 1);
      if (!d0) return 1e9;
      const E = i2.apoyos.length === 0
        ? esfuerzosVoladizo(P, i2, d0, 1)
        : winkler(i2, estratos, P, Math.max(factorSobreempotramiento(i2) * d0, Math.max(0.2 * H, 1)), EI, i2.FS);
      peor = Math.max(peor, E.Mmax);
    }
    return peor;
  };
  let lo = 0.3, hi = Math.max(inp.H * 2 + 3, 6);
  if (need(lo) > Mcap) return null;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; need(m) <= Mcap ? lo = m : hi = m; }
  return Math.floor(lo * 20) / 20;    // a múltiplos de 5 cm, del lado seguro
}

/* ============================================================
   8 · Exigencias normativas y dictamen
   ============================================================ */
/** Gobierna la combinación con más incumplimientos y, en empate, la de
    mayor hinca. Cumplir exige cumplir en las dos. */
function envolventeEnfoque1(c1, c2) {
  const falla = R => !R || !R.gob ? 99
    : R.dic.R.filter(x => !x.els && !x.info && !x.ok).length;
  const prof = R => (R && R.D) || 0;
  const peor = (falla(c2) > falla(c1) || (falla(c2) === falla(c1) && prof(c2) > prof(c1))) ? c2 : c1;
  const otra = peor === c1 ? c2 : c1;
  const R = peor;
  if (R && R.dic) {
    R.dic.todo = !!(c1.dic && c2.dic && c1.dic.todo && c2.dic.todo);
    R.dic.okElemento = !!(c1.dic && c2.dic && c1.dic.okElemento && c2.dic.okElemento);
    R.dic.okSistema = !!(c1.dic && c2.dic && c1.dic.okSistema && c2.dic.okSistema);
  }
  R.combinaciones = [c1, c2];
  R.combinacion = peor.EX.da;
  R.avisos = R.avisos || [];
  R.avisos.push('Enfoque 1 de EN 1997: gobierna la combinación ' + peor.EX.da
    + ' (D = ' + prof(peor).toFixed(2).replace('.', ',') + ' m frente a '
    + prof(otra).toFixed(2).replace('.', ',') + ' m de la ' + otra.EX.da + ').');
  return R;
}

/* ============================================================
   Marcos de verificación
   ------------------------------------------------------------
   Los tres enfoques se reducen al mismo juego de coeficientes:

     gPhi, gC, gCu   minoran la resistencia del terreno
     gG, gQ          mayoran las acciones permanente y variable
     gR              minora la resistencia pasiva movilizada
     glo, sif, fon   factores de seguridad exigidos

   · Factor de seguridad (ASD): no se minora ni se mayora nada
     (todos los coeficientes a 1) y la seguridad se pide como FS.
     El CTE DB SE-C es un caso particular con sus valores de tabla.
   · Estados límite (LSD): se minoran suelo y resistencia, se mayoran
     acciones, y los FS exigidos bajan a la unidad.
   · EN 1997: un LSD con los juegos A, M y R normalizados.
   ============================================================ */

const A1 = { gG: 1.35, gQ: 1.50 };
const A2 = { gG: 1.00, gQ: 1.30 };
const M1 = { gPhi: 1.00, gC: 1.00, gCu: 1.00 };
const M2 = { gPhi: 1.25, gC: 1.25, gCu: 1.40 };
const R1 = { gR: 1.00 }, R2 = { gR: 1.40 }, R3 = { gR: 1.00 };

export const ENFOQUES_EC7 = {
  '1':   { nombre: 'Enfoque 1 · ambas combinaciones', combinaciones: ['1-1', '1-2'] },
  '1-1': { ...A1, ...M1, ...R1, nombre: 'Enfoque 1, combinación 1 (A1 + M1 + R1)' },
  '1-2': { ...A2, ...M2, ...R1, nombre: 'Enfoque 1, combinación 2 (A2 + M2 + R1)' },
  '2':   { ...A1, ...M1, ...R2, nombre: 'Enfoque 2 (A1 + M1 + R2)' },
  '3':   { ...A2, ...M2, ...R3, nombre: 'Enfoque 3 (A2 + M2 + R3)' },
};

const SIN_MINORAR = { gPhi: 1, gC: 1, gCu: 1, gG: 1, gQ: 1, gR: 1 };
const nz = (x, d) => (isFinite(+x) && +x > 0 ? +x : d);

export function exigencias(nor) {
  const sen = !!nor.sensibles, des = nor.des;
  const marco = nor.marco || 'cte';

  /* --- criterios fijados a mano --- */
  if (marco === 'man') return {
    ...SIN_MINORAR, ...nor, marco: 'man', manual: true, teoria: 'asd',
    ref: 'Criterios fijados manualmente por el redactor',
  };

  /* --- factor de seguridad, valores del redactor --- */
  if (marco === 'asd') return {
    ...SIN_MINORAR, marco: 'asd', teoria: 'asd', manual: false, situa: nor.situa, sensibles: sen,
    glo: nz(nor.glo, 1.5), sif: nz(nor.sif, 2.0), fon: nz(nor.fon, 2.5),
    pas: nz(nor.pas, 1.5), des,
    ref: 'Teoría del factor de seguridad · coeficientes del redactor',
  };

  /* --- estados límite, coeficientes del redactor --- */
  if (marco === 'lsd') {
    const gG = nz(nor.gG, 1.35), gR = nz(nor.gR, 1.40);
    return {
      marco: 'lsd', teoria: 'lsd', manual: false, situa: nor.situa, sensibles: sen,
      gPhi: nz(nor.gPhi, 1.25), gC: nz(nor.gC, 1.25), gCu: nz(nor.gCu, 1.40),
      gG, gQ: nz(nor.gQ, 1.50), gR,
      pas: gG * gR, glo: nz(nor.glo, 1.0), sif: nz(nor.sif, 1.5), fon: nz(nor.fon, 1.0), des,
      ref: 'Teoría de los estados límite · coeficientes parciales del redactor',
    };
  }

  /* --- EN 1997 --- */
  if (marco === 'ec7') {
    const da = ENFOQUES_EC7[nor.da] ? nor.da : '2';
    const E = ENFOQUES_EC7[da];
    return {
      marco: 'ec7', da, teoria: 'lsd', manual: false, situa: nor.situa, sensibles: sen,
      gPhi: E.gPhi, gC: E.gC, gCu: E.gCu, gG: E.gG, gQ: E.gQ, gR: E.gR,
      pas: E.gG * E.gR,
      /* Con valores de cálculo la comprobación es acción ≤ resistencia. El
         sifonamiento se mantiene como HYD, con γG,dst/γG,stb = 1,35/0,90. */
      glo: 1.0, sif: 1.5, fon: 1.0, des,
      ref: 'UNE-EN 1997-1 · ' + E.nombre,
    };
  }

  /* --- CTE DB SE-C, tabla 2.1 (factor de seguridad) --- */
  const ex = nor.situa === 'ex';
  return {
    ...SIN_MINORAR, marco: 'cte', teoria: 'asd', situa: ex ? 'ex' : 'pt',
    sensibles: sen, manual: false,
    glo: ex ? 1.2 : 1.8, sif: 2.0, fon: sen ? 2.5 : 2.0,
    pas: ex ? 1 / 0.8 : 1 / 0.6, des,
    ref: 'CTE DB SE-C, tabla 2.1 · situación '
       + (ex ? 'extraordinaria' : 'persistente o transitoria'),
  };
}

/**
 * Valores de cálculo del terreno: la resistencia se minora por los
 * coeficientes del marco. El ángulo de rozamiento se minora sobre su
 * tangente, como pide EN 1997-1.
 */
export function estratosDeCalculo(estratos, EX) {
  if (EX.gPhi === 1 && EX.gC === 1 && EX.gCu === 1) return estratos;
  const gr = 180 / Math.PI;
  return estratos.map(s => ({
    ...s,
    phi: Math.atan(Math.tan((+s.phi || 0) / gr) / EX.gPhi) * gr,
    c: (+s.c || 0) / EX.gC,
    cu: (+s.cu || 0) / EX.gCu,
  }));
}

export function chequeos(R) {
  const { inp, gob, estratos } = R;
  /* La profundidad que gobierna es la del elemento realmente adoptado: con
     carriles hincados no coincide con la de una pantalla continua. */
  const D = R.D != null ? R.D : gob.tab.D;
  const Lw = inp.H + D;
  const dh = Math.max(0, Math.min(inp.H + inp.nfI, Lw) - Math.min(inp.nfT, Lw));
  const Lf = estratoEn(estratos, inp.H + D / 2);
  const FSsif = dh > 0.01 ? (2 * D * (Lf.gs - GW)) / (GW * dh) : null;
  /* CTE 6.3.2.2.2 (6.14): la tensión vertical TOTAL a nivel del fondo, con la
     sobrecarga y con el peso saturado de las tierras bajo el nivel freático;
     es la misma que usan los empujes. */
  const sv = gob.P.stR[Math.min(gob.P.iH, gob.P.n - 1)];
  const gmed = inp.H > 0 ? (sv - inp.q) / inp.H : 18;
  /* Se revisan TODOS los estratos cohesivos comprendidos entre el fondo y la punta,
     no solo el que aparece inmediatamente bajo la excavación. */
  /* El levantamiento del fondo lo puede gobernar una capa blanda situada por debajo de la
     punta, así que se explora hasta H + máx(D; 0,7·H; 2 m). */
  let FSlev = null, Lfondo = estratoEn(estratos, inp.H + 0.5), zlev = null;
  const zTope = inp.H + Math.max(D, 0.7 * inp.H, 2);
  for (let z = inp.H + 0.05; z <= zTope; z += 0.25) {
    const L = estratoEn(estratos, z);
    if (L.dr !== 'coh' || !(L.cu > 0)) continue;
    const fs = 5.14 * L.cu / sv;
    if (FSlev === null || fs < FSlev) { FSlev = fs; Lfondo = L; zlev = z; }
  }
  return { dh, FSsif, FSlev, Lfondo, zlev, gmed, sv };
}

export function dictamen(R) {
  const { inp, gob, EX, glob } = R, tab = gob.tab, C = chequeos(R);
  const carril = R.elemento === 'carril' ? R.mejorCarril : null;
  const nEl = R.familia === 'perfil' ? 'perfil' : 'carril';
  const nPl = nEl + 'es';
  const desp = R.despElem || R.desp;
  const f1 = x => x.toFixed(1).replace('.', ','), f2 = x => x.toFixed(2).replace('.', ',');
  const f0e = x => Math.round(x).toLocaleString('es-ES');
  const L = [];

  /* ---------- lo que afecta al elemento hincado ---------- */
  if (carril) {
    /* Aplicabilidad. Entre carriles no se entiba: el terreno tiene que
       sostenerse solo, por arqueo entre perfiles. Eso lo hace un suelo
       cohesivo y no lo hace un granular, ni ningún suelo con agua. */
    const hastaFondo = [];
    let zz = 0;
    for (const L of R.estratos) {
      if (zz < inp.H) hastaFondo.push(L);
      zz += +L.e || 0;
    }
    const granulares = hastaFondo.filter(L => L.dr !== 'coh');
    L.push({ g: 'elemento', c: 'Terreno apto para ' + nPl + ' sin entibación',
      v: granulares.length
        ? 'hay ' + granulares.length + ' estrato' + (granulares.length > 1 ? 's' : '')
          + ' no cohesivo sobre el fondo: ' + granulares.map(x => x.n).join(', ')
        : 'todos los estratos sobre el fondo son cohesivos',
      e: 'cohesivo en toda la altura libre', ok: granulares.length === 0,
      n: 'Sin entibación el terreno salva el vano entre ' + nPl + ' por arqueo, '
       + 'cosa que un granular no hace' });

    const aguaEnAltura = inp.nfT < inp.H - 0.01;
    L.push({ g: 'elemento', c: 'Ausencia de agua',
      v: aguaEnAltura
        ? 'nivel freático a ' + f2(inp.nfT) + ' m, por encima del fondo (' + f2(inp.H) + ' m)'
        : 'sin agua por encima del fondo de excavación',
      e: 'nivel freático bajo el fondo', ok: !aguaEnAltura,
      n: 'El agua arrastra el terreno por el hueco entre ' + nPl + ': con nivel freático '
       + 'en la altura libre la solución no es válida' });

    const Madm = carril.c.W * R.sadmC / 1000;          // kN·m por elemento
    L.push({ g: 'elemento', c: 'Capacidad estructural del ' + nEl,
      v: 'M = ' + f1(carril.M) + ' kN·m frente a ' + f1(Madm) + ' kN·m admisibles',
      e: 'M ≤ M admisible', ok: carril.M <= Madm * 1.001,
      n: 'Sección del ' + nEl + ' con la tensión admisible fy/γM' });
    L.push({ g: 'elemento', c: 'Separación entre ' + nPl,
      v: f2(carril.s) + ' m', e: '≤ ' + f2(inp.sMaxAdm) + ' m',
      ok: carril.s <= inp.sMaxAdm + 0.005,
      n: carril.s <= 0.305
        ? 'Está en el mínimo constructivo de 0,30 m: el ' + nEl + ' va al límite'
        : 'Separación deducida del momento admisible del ' + nEl });
  } else {
    L.push({ g: 'elemento', c: 'Capacidad estructural de la tablestaca',
      v: 'M = ' + f1(tab.E.Mmax) + ' kN·m/m frente a ' + f1(tab.cap.M) + ' kN·m/m admisibles',
      e: 'M ≤ M admisible', ok: tab.cumple,
      n: tab.cap.catalogo
        ? (tab.cap.reescalado
          ? 'Momento de catálogo (' + f1(tab.cap.Mcat) + ' kN·m/m con γM ' + f2(tab.cap.gMcat) + ') llevado a γM ' + f2(inp.gM) + ' · UNE-EN 1993-5'
          : 'Momento admisible de catálogo · UNE-EN 1993-5')
        : 'Código Estructural (RD 470/2021) · UNE-EN 1993-5' });
  }

  /* ---------- lo que afecta al conjunto tablestaca/carril + terreno ---------- */
  /* Bajo estados límite no procede hablar de factor de seguridad sobre el
     pasivo: lo que hay es una resistencia minorada y unas acciones mayoradas. */
  L.push({ g: 'sistema', c: 'Equilibrio de la pantalla (rotación o traslación)',
    v: EX.teoria === 'lsd'
      ? 'D = ' + f2(R.D != null ? R.D : tab.D) + ' m con el pasivo dividido por '
        + f2(inp.FS) + ' (γG·γR)'
      : 'FS = ' + f2(inp.FS) + ' sobre el empuje pasivo',
    e: EX.teoria === 'lsd' ? 'existe equilibrio con los valores de cálculo' : '≥ ' + f2(EX.pas),
    ok: inp.FS >= EX.pas - 0.005, n: EX.ref });
  if (glob) L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    v: 'FS = ' + f2(glob.crit.FS), e: '≥ ' + f2(EX.glo), ok: glob.crit.FS >= EX.glo,
    n: EX.ref });
  if (C.FSsif !== null) L.push({ g: 'sistema', c: 'Sifonamiento en el fondo',
    v: 'FS = ' + f2(C.FSsif), e: '≥ ' + f2(EX.sif), ok: C.FSsif >= EX.sif,
    n: EX.ref });
  else L.push({ g: 'sistema', c: 'Sifonamiento en el fondo',
    v: 'No procede (sin desnivel de agua)', e: '—', ok: true, n: 'CTE DB SE-C, 6.3.2.2' });
  if (C.FSlev !== null) L.push({ g: 'sistema', c: 'Estabilidad del fondo de excavación',
    v: 'FS = ' + f2(C.FSlev), e: '≥ ' + f2(EX.fon), ok: C.FSlev >= EX.fon,
    n: EX.ref });
  /* Equilibrio vertical: la componente descendente del rozamiento del trasdós más el peso
     propio deben ser absorbidos por el fuste y la punta (CTE DB SE-C 6.3). */
  if (R.vert) L.push({ g: 'sistema', c: 'Equilibrio vertical de la pantalla',
    v: 'V = ' + f1(R.vert.V) + ' kN/m frente a ' + f0e(R.vert.Rd) + ' kN/m disponibles',
    e: 'FS ≥ 2,0', ok: R.vert.FS >= 2.0, info: true,
    n: 'Resistencia estimada a partir del N SPT; comprobar con el estudio geotécnico'
     + (R.vert.Vanc ? '. Incluye ' + f1(R.vert.Vanc) + ' kN/m de componente vertical de los '
        + 'tirantes' : '') });
  if (R.kranz) {
    R.kranz.niveles.forEach(k => {
      L.push({ g: 'sistema', c: 'Conjunto anclado · bloque de Kranz hasta el tirante ' + k.nivel,
        v: 'FS = ' + f2(k.FS) + ' · esfuerzo posible ' + f1(k.Apos) + ' frente a '
         + f1(k.A) + ' kN/m',
        e: '≥ ' + f2(R.kranz.exigido), ok: k.cumple,
        n: 'Macizo entre la pantalla, el centro del bulbo y la punta; DIN 4125' });
    });
  }
  if (R.atado && R.atado.usar) {
    R.atado.niveles.filter(x => !x.nula).forEach((x, i) => {
      L.push({ g: 'elemento', c: 'Viga de atado del nivel ' + (i + 1),
        v: x.viga.nom + ' · σ = ' + f1(x.sig) + ' frente a ' + f1(x.sadm) + ' MPa',
        e: 'σ ≤ fy/γM', ok: x.cumple,
        n: 'Continua sobre los apoyos cada ' + f2(x.s) + ' m, M = q·s²/10 = ' + f1(x.M)
         + ' kN·m, flectando en horizontal sobre el eje fuerte' });
    });
  } else if (R.atado && !R.atado.usar) {
    L.push({ g: 'elemento', c: 'Viga de atado', v: 'no se dispone', e: '—', ok: true,
      info: true, n: 'El apoyo repartido del modelo la da por supuesta: sin ella hay que '
       + 'comprobar aparte la flexión horizontal del paramento entre apoyos' });
  }
  if (R.codales && R.codales.niveles.some(x => !x.nula)) {
    R.codales.niveles.filter(x => !x.nula).forEach((x, i) => {
      L.push({ g: 'elemento', c: 'Pandeo del codal del nivel ' + (i + 1),
        v: x.perfil.nom + ' cada ' + f2(x.sep) + ' m · N = ' + f1(x.N)
         + ' kN frente a ' + f1(x.NbRdEf) + ' kN',
        e: 'N ≤ Nb,Rd·(1 − Mpp/MRd)', ok: x.cumple,
        n: 'Eje débil con la luz libre de ' + f2(x.luz) + ' m, curva c de EN 1993-1-1, '
         + 'más la flexión del peso propio' });
    });
  }
  if (R.tirantes) {
    R.tirantes.lista.forEach((t, i) => {
      L.push({ g: 'sistema', c: 'Arrancamiento del tirante ' + (i + 1) + ' · z ' + f2(t.z) + ' m',
        v: 'N = ' + f1(t.N) + ' kN frente a ' + f1(t.Rd) + ' kN de bulbo',
        e: 'N ≤ Ra,d', ok: t.cumple,
        n: 'Bulbo de ' + f1(t.Lb) + ' m con τ = ' + f0e(t.tau) + ' kPa, valor presuntivo: '
         + 'la longitud definitiva se confirma con los ensayos de UNE-EN 1537' });
    });
  }
  if (desp) {
    const rel = 100 * Math.abs(desp.vHead) / 1000 / inp.H;
    L.push({ g: 'sistema', c: 'Desplazamiento en cabeza',
      v: f1(desp.vHead) + ' mm (' + f2(rel) + ' % de H)',
      e: '≤ ' + f2(EX.des) + ' % de H', ok: rel <= EX.des, els: true,
      n: 'Aptitud al servicio. El DB SE-C (2.4.3.1) no fija un límite general: debe establecerse en proyecto' });
  }

  const ult = L.filter(x => !x.els && !x.info);
  const deGrupo = g => ult.filter(x => x.g === g);
  return {
    R: L, C,
    todo: ult.every(x => x.ok),
    serv: L.filter(x => x.els).every(x => x.ok),
    info: L.filter(x => x.info).every(x => x.ok),
    okElemento: deGrupo('elemento').every(x => x.ok),
    okSistema:  deGrupo('sistema').every(x => x.ok),
    EX,
  };
}

/* ============================================================
   9 · Orquestador: del modelo al resultado completo
   ============================================================ */
export function calcular(modelo, opciones = {}) {
  const nor = modelo.normativa || {};
  /* El enfoque 1 obliga a comprobar las dos combinaciones: se calculan
     ambas y se presenta la que gobierna, exigiendo que cumplan las dos. */
  if (nor.marco === 'ec7' && (nor.da || '2') === '1' && !opciones.unaSola) {
    const c1 = calcular({ ...modelo, normativa: { ...nor, da: '1-1' } }, { unaSola: true });
    const c2 = calcular({ ...modelo, normativa: { ...nor, da: '1-2' } }, { unaSola: true });
    return envolventeEnfoque1(c1, c2);
  }
  const m = modelo;
  const inp = {
    H: +m.geom.H, Lm: +m.geom.Lm, q: +m.cargas.q,
    nfT: +m.agua.nfT, nfI: +m.agua.nfI,
    FS: 1.5, gM: +m.acero.gM, fyT: +m.acero.fyT, fyC: +m.acero.fyC,
    alfa: +m.hip.alfa, optMin: !!m.hip.optMin, optGrieta: !!m.hip.optGrieta,
    sMaxAdm: +m.acero.sMax,
    familia: m.acero.elemento === 'perfil' ? 'perfil' : 'carril',
    apoyos: (m.geom.apoyos || []).map(a => ({ z: +a.z, tipo: a.tipo, k: +a.k || 1e6 }))
                                 .sort((a, b) => a.z - b.z),
  };
  const EX = exigencias(m.normativa);
  /* El divisor del pasivo recoge a la vez la mayoración de la acción
     permanente y la minoración de la resistencia; la sobrecarga entra con
     gQ/gG para que su mayoración resulte la suya y no la permanente. */
  inp.FS = EX.manual ? +m.normativa.pas : Math.round(EX.pas * 100) / 100;
  inp.q = inp.q * (EX.gQ || 1) / (EX.gG || 1);
  inp.gAccion = EX.gG || 1;
  inp.Dmax = Math.max(25, 5 * inp.H);
  inp.grado = GRADO_POR_FY[inp.fyT] || '45';

  /* Valores de cálculo del terreno según el marco elegido. */
  const estratos = estratosDeCalculo(m.estratos, EX);
  /* forma del terreno del trasdós; lo que queda por encima de la coronación
     pesa como el primer estrato y es acción permanente */
  inp.terreno = m.tipo === 'foso' ? terrenoDe({}) : terrenoDe(m.geom);   // el foso, con terreno horizontal
  inp.gT = estratos.length ? +estratos[0].g || 0 : 0;
  const sadmT = inp.fyT / inp.gM, sadmC = inp.fyC / inp.gM;
  const hayCoh = estratos.some(s => s.dr === 'coh' && s.cu > 0);
  const fases = hayCoh ? ['CP', 'LP'] : ['LP'];
  const A = fases.map(f => analizarFase(inp, estratos, f, sadmT, sadmC));
  const val = A.filter(a => a.ok);
  let gob = null;
  if (val.length) gob = val.reduce((x, y) => (y.tab.E.Mmax + y.tab.D > x.tab.E.Mmax + x.tab.D ? y : x));

  const R = { modelo: m, inp, estratos, estratosCar: m.estratos, A, gob,
              sadmT, sadmC, hayCoh, EX, avisos: [] };
  const T = inp.terreno;
  if (T.forma !== 'horizontal' && T.beta > 0) {
    const flojos = estratos.filter(s => s.phi > 0 && s.phi <= T.beta);
    if (flojos.length) {
      R.avisos.push(`El talud del trasdós (${T.beta}º) es más empinado que el rozamiento de `
        + `${flojos.map(s => s.n).join(', ')}: no se sostiene solo. Se ha calculado con β = φ − 1º; `
        + 'revisa la estabilidad del talud aparte.');
    }
    if (T.forma !== 'talud' && !(T.ht > 0)) R.avisos.push('El talud del trasdós no tiene altura: se ha calculado como terreno horizontal.');
  }
  if (!gob) return R;

  /* Perfil adoptado. La referencia guardada en el proyecto es el NOMBRE, nunca un
     índice: así, ampliar o reordenar el catálogo no cambia los proyectos ya guardados. */
  const soloSBH = !!m.acero.soloSBH, sel = m.acero.perfil;
  let t0 = sel ? perfilPorNombre(sel) : null;
  if (sel && !t0) R.avisos.push('El perfil «' + sel + '» guardado en el proyecto no figura en los '
    + 'catálogos cargados; se ha vuelto a elegir perfil automáticamente.');
  if (!t0) {
    if (soloSBH) t0 = gob.tab.cand.find(t => t.propio)
        || PERFILES.filter(t => t.propio).sort((a, b) => b.W - a.W)[0];
    else t0 = gob.tab.cand[0];
  }
  gob.tab.perfil = t0; gob.tab.soloSBH = soloSBH;
  const cap = t0 ? capacidad(t0, inp.grado, sadmT, inp.gM) : { M: 0, catalogo: false };
  gob.tab.cap = cap;
  gob.tab.cumple = !!t0 && cap.M >= gob.tab.E.Mmax;

  /* Rigidez real. Con apoyos, los esfuerzos dependen de EI, así que hay que iterar:
     se recalculan con la rigidez del perfil elegido y se vuelve a seleccionar. */
  const EIde = t => 2.1 * (t.I || t.W * t.h / 20);
  R.EIt = t0 ? EIde(t0) : 2.1 * gob.tab.Wreq * 400 / 20;
  if (inp.apoyos.length > 0) {
    for (let it = 0; it < 3; it++) {
      gob.tab.E = aValorDeCalculo(winkler(inp, estratos, gob.P, gob.tab.D, R.EIt, inp.FS), inp.gAccion);
      gob.tab.Wreq = 1000 * gob.tab.E.Mmax / sadmT;
      gob.tab.cand = PERFILES.filter(t => capacidad(t, inp.grado, sadmT, inp.gM).M >= gob.tab.E.Mmax)
                             .sort((a, b) => a.peso - b.peso);
      let nuevo;
      /* La referencia es el NOMBRE del perfil. Aquí quedaba la búsqueda por
         índice de la versión antigua, que con un nombre daba undefined y
         descartaba en silencio la elección del usuario. */
      if (sel) nuevo = perfilPorNombre(sel) || t0;
      else if (soloSBH) nuevo = gob.tab.cand.find(t => t.propio)
        || PERFILES.filter(t => t.propio).sort((a, b) => b.W - a.W)[0];
      else nuevo = gob.tab.cand[0];
      if (!nuevo || (t0 && nuevo.nom === t0.nom)) { t0 = nuevo || t0; break; }
      t0 = nuevo; R.EIt = EIde(t0);
    }
    gob.tab.perfil = t0;
    Object.assign(cap, capacidad(t0, inp.grado, sadmT, inp.gM));
    gob.tab.cumple = !!t0 && cap.M >= gob.tab.E.Mmax;
  }
  if (!opciones.rapido) gob.tab.Hmax = t0 ? alturaMax(inp, estratos, cap.M, hayCoh, R.EIt) : null;

  /* equilibrio vertical */
  {
    const iT = Math.min(Math.round((inp.H + gob.tab.D) / DZ), gob.P.n - 1);
    let Vdesc = 0;
    for (let i = 0; i <= iT; i++) {
      const Lz = estratoEn(estratos, i * DZ);
      Vdesc += gob.P.pa[i] * DZ * Math.tan(Lz.phi * Lz.dd * Math.PI / 180);
    }
    const peso = t0 ? t0.peso * gob.tab.L * 9.81 / 1000 : 0;
    const V = Vdesc + peso;
    R.vert = { V, Vdesc, peso, Rd: gob.tab.hin.R, FS: V > 0.01 ? gob.tab.hin.R / V : 99 };
  }

  /* desplazamientos en servicio (pasivo sin minorar) */
  R.desp = winkler(inp, estratos, gob.P, gob.tab.D, R.EIt, 1);
  const esPerfil = inp.familia === 'perfil';
  const nEl = esPerfil ? 'perfil' : 'carril';
  const nomSel = esPerfil ? m.acero.perfilH : m.acero.carril;
  const carrilSel = nomSel ? discretoPorNombre(inp.familia, nomSel) : null;
  if (nomSel && !carrilSel) R.avisos.push('El ' + nEl + ' «' + nomSel + '» guardado en el '
    + 'proyecto no figura en los catálogos cargados; se ha vuelto a elegir el más ligero.');
  /* «Viable» solo quiere decir que se encontró equilibrio. Para elegir hay que
     exigir además que la sección del carril aguante el momento con la separación
     adoptada; si ninguno lo consigue se propone el más ligero y se avisa. */
  const aguanta = x => x.viable && x.M <= x.c.W * sadmC / 1000 * 1.001;
  const porPeso = (a, b) => a.kgTot - b.kgTot;
  const viables = gob.carriles.filter(x => x.viable).sort(porPeso);
  const aptos = gob.carriles.filter(aguanta).sort(porPeso);
  let mj;
  if (carrilSel) {
    mj = gob.carriles.find(x => x.c.nom === carrilSel.nom && x.viable);
  } else {
    mj = aptos[0] || viables[0];
    if (!aptos.length && viables.length && m.acero.elemento !== 'tablestaca')
      R.avisos.push('Ningún ' + nEl + ' del catálogo aguanta esta excavación ni siquiera a la '
        + 'separación mínima de 0,30 m. Se muestra el más ligero, que no cumple: hace falta '
        + 'apuntalar, reducir la altura o pasar a tablestaca.');
  }
  R.mejorCarril = mj || null;
  if (mj) R.despC = winkler(inp, estratos, gob.P, mj.D, 2.1 * mj.c.Ix / mj.s, 1);

  R.tributario = repartoTributario(gob.P, inp)
    .map(t => ({ ...t, R: t.R * (inp.gAccion || 1) }));
  R.apoyosProyecto = inp.apoyos.map((a, i) => {
    const w = (gob.tab.E.reacciones || []).find(r => Math.abs(r.z - a.z) < 0.3);
    const t = R.tributario[i];
    return { z: a.z, tipo: a.tipo, Rw: w ? w.R : 0, Rt: t ? t.R : 0,
             R: Math.max(w ? w.R : 0, t ? t.R : 0) };
  });
  /* Elemento adoptado. De él dependen la profundidad de hinca y, con ella, todas
     las comprobaciones del conjunto: estabilidad global, sifonamiento y fondo. */
  /* R.elemento distingue pantalla continua de elemento discreto; R.familia
     dice cuál de los dos discretos es, que solo cambia el catálogo y el
     rótulo, no el cálculo. */
  R.familia = inp.familia;
  R.elemento = m.acero.elemento === 'tablestaca' ? 'tablestaca' : 'carril';
  if (R.elemento === 'carril' && !mj) {
    R.avisos.push('Ningún ' + nEl + ' del catálogo resuelve esta excavación con la separación '
      + 'máxima admitida; se muestran los resultados de la tablestaca.');
    R.elemento = 'tablestaca';
  }
  R.D = R.elemento === 'carril' ? mj.D : gob.tab.D;
  R.despElem = R.elemento === 'carril' ? R.despC : R.desp;

  /* Tirantes: con la hinca ya decidida se puede situar la cuña activa y, con
     ella, la longitud libre. Su componente vertical baja a la punta, así que
     entra en el equilibrio vertical de la pantalla. */
  R.tirantes = calcularTirantes(R, m.anclaje || {});
  if (R.tirantes && R.vert) {
    R.vert.Vanc = R.tirantes.Nv;
    R.vert.V = R.vert.Vdesc + R.vert.peso + R.tirantes.Nv;
    R.vert.FS = R.vert.V > 0.01 ? R.vert.Rd / R.vert.V : 99;
  }
  /* Estabilidad del conjunto anclado. DIN 4125 pide 1,5 en obra definitiva
     y se admite 1,3 en provisional, que es lo que declara el elemento. */
  if (R.tirantes) {
    const provis = /provisional/i.test((m.obra && m.obra.elem) || '');
    R.kranz = kranz(R, provis ? 1.3 : 1.5, DZ);
  }
  /* Codales: de la reacción por metro al perfil y a cuántos hacen falta. */
  R.codales = calcularCodales(R, m.codal || {});
  /* La viga de atado va después: necesita saber cada cuánto están las piezas
     que ata, y eso lo acaban de decidir los dos cálculos anteriores. */
  R.atado = calcularAtado(R, m.atado || {});

  R.glob = estabilidadGlobal(inp, estratos, gob.P, R.D);
  R.dic = dictamen(R);
  return R;
}
