/* ============================================================
   HINCA Suite · Zapatas · Cálculo
   ------------------------------------------------------------
   Para cada caso de carga, la resultante en la base (cargas del
   pilar, peso de la zapata y del relleno, subpresión) y:

   · reparto de tensiones con despegue: plano σ = a + b·x + c·y en
     la parte comprimida, por iteración (zapata rectangular con
     excentricidad en las dos direcciones);
   · hundimiento, CTE DB SE-C anejo F: ancho equivalente B* × L*
     (4.3.1.3), factores de forma (F.3 a F.5), de inclinación (F.6
     a F.8) y, si se piden y D ≥ 2 m, de profundidad (F.1, F.2);
     sin drenaje en tensiones totales (F.1.1.2) y con drenaje en
     efectivas con el agua interpolada (F.16). Además, el estrato
     más débil bajo la base, con la carga repartida 2:1;
   · o, con la tensión admisible del estudio, σmed ≤ σadm y
     σmáx ≤ 1,25·σadm;
   · deslizamiento (4.2.2.1.2 y 4.2.2.2): δ = ¾·φ′ y a′ = 0 con
     drenaje; a = cu sin drenaje; sin el pasivo de delante;
   · vuelco alrededor del borde y excentricidad (e ≤ B/n);
   · asiento en combinación casi permanente: incremento de tensión
     de la presión neta real (rectángulos de Holl superpuestos)
     integrado hasta la profundidad de influencia de la resistencia
     estructural, con el módulo edométrico o, en las arcillas con
     Cc, la consolidación; en el centro, en el punto característico
     (0,37·B y 0,37·L del centro) y en los bordes, y el giro;
   · armado (Código Estructural, art. 58): rígida si el vuelo no
     pasa de 2h, por bielas y tirantes (58.4.1.1); flexible, por
     flexión en la sección S1 a 0,15 del pilar dentro de su cara
     (58.4.2.1.1), con cortante a un canto; punzonamiento según
     UNE-EN 1992-1-1 6.4.4(2), descontando la reacción del terreno.

   Unidades: m, kN, kPa, mm en las barras.
   ============================================================ */
import { erroresCargasZapata } from './modelo.js';
import { lector, avisosSustitucion } from '../valores.js';
import { RECUBRIMIENTO_FIJO } from '../durabilidad.js';
import { coeficientesZapata } from '../coeficientes.js';
import { hormigon, acero, ambiente, areaPorMetro, anclajeConPatilla, cuantiasMinimas, masaBarra,
         SEPARACIONES } from '../muro/materiales.js';
import { armaduraFlexion, minimaMecanica, cortanteSinArmadura } from '../muro/seccion.js';
import { estratoA, tensionPrevia, tensionEsquina, deformabilidad, profundidadInfluencia, GW } from '../losa/subsuelo.js';
import { punzonamiento } from '../losa/armado.js';
import { eoedSuelo } from '../suelos.js';
import { abajo, arriba, pareja, minimo, noFinito } from '../formato.js';
import { nfDe } from '../agua.js';

const rad = g => g * Math.PI / 180;
const r5 = x => Math.round(x * 20) / 20;
const f1 = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : noFinito(x));   // GT2-39
const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : noFinito(x));   // GT2-39

/* Coeficientes del armado: las cargas de una zapata vienen de la estructura
   (Código Estructural); con la opción del CTE, γE de la tabla 2.1. */
export const ARMADO_ZAPATA = {
  ce: { gG: 1.35, gQ: 1.5, nom: 'Código Estructural · 1,35·G + 1,5·Q' },
  cte: { gG: 1.6, gQ: 1.6, nom: 'CTE DB SE-C, tabla 2.1 · γE = 1,6' },
  cteReducido: { gG: 1.8, gQ: 1.8, nom: 'CTE DB SE-C, tabla 2.1 · γE = 1,8 (control reducido)' },
};

/* Precios de referencia, solo para comparar soluciones (los del módulo de muros). */
export const PRECIOS_ZAPATA = { hormigon: 110, limpieza: 75, acero: 1.3, encofrado: 25, excavacion: 12 };

/* GT-15 · CTE DB SE-C, tabla 2.2: distorsión angular límite según la estructura */
export const DISTORSION_CTE = {
  isostatica: { n: 300, nom: 'Estructuras isostáticas y muros de contención' },
  reticulada: { n: 500, nom: 'Estructuras reticuladas con tabiquería de separación' },
  paneles: { n: 700, nom: 'Estructuras de paneles prefabricados' },
  cargaArriba: { n: 1000, nom: 'Muros de carga sin armar, flexión hacia arriba' },
  cargaAbajo: { n: 2000, nom: 'Muros de carga sin armar, flexión hacia abajo' },
};
/** Distorsión angular entre dos apoyos: diferencia de asientos (mm) dividida por la luz (m). */
export const distorsionAngular = (s1, s2, luz) => Math.abs(s1 - s2) / 1000 / luz;
export function exigenciasZapata(n = {}) {
  const A = ARMADO_ZAPATA[n.armado] || ARMADO_ZAPATA.ce;
  const sust = [], v = lector(sust);                                  // GT-17
  return { ref: 'CTE DB SE-C, tabla 2.1 · situación persistente', hund: v(n.hund, 3, 'hund'), desliz: v(n.desliz, 1.5, 'desliz'),
           vuelco: v(n.vuelco, 2, 'vuelco'), excentricidad: [3, 4, 6].includes(+n.excentricidad) ? +n.excentricidad : 6,
           psi2: v(n.psi2, 0.3, 'psi2', { cero: true, max: 1 }), asiento: v(n.asiento, 25, 'asiento'), giro: v(n.giro, 0, 'giro', { cero: true }),
           sustituciones: sust,
           giroRef: String(n.giroRef || '').trim(),
           estructura: DISTORSION_CTE[n.estructura] ? n.estructura : 'reticulada',
           distorsion: +n.distorsion > 0 ? +n.distorsion : (DISTORSION_CTE[n.estructura] || DISTORSION_CTE.reticulada).n,
           distorsionRef: +n.distorsion > 0 ? 'límite propio del proyecto' : 'CTE DB SE-C, tabla 2.2 · ' + (DISTORSION_CTE[n.estructura] || DISTORSION_CTE.reticulada).nom,
           vecino: { luz: Math.max(0, +(n.vecino && n.vecino.luz) || 0), asiento: +(n.vecino && n.vecino.asiento) || 0 },
           m: v(n.m, 0.2, 'm', { max: 0.99 }), gG: A.gG, gQ: A.gQ, armado: A.nom };
}

/** Dimensiones de cálculo: la corrida, por metro de muro. */
export function geometriaZapata(g) {
  const corrida = g.tipo === 'corrida';
  return { corrida, B: +g.B, L: corrida ? 1 : +g.L, h: +g.h, D: +g.D, cx: +g.cx, cy: corrida ? 1 : +g.cy,
           gR: +g.gRelleno > 0 ? +g.gRelleno : 20 };
}

/* ---------------- reparto de tensiones ---------------- */
/**
 * Tensiones de contacto de una zapata B × L con la resultante N en (ex, ey) desde el
 * centro. Sin tracciones: si la resultante sale del núcleo central, solo trabaja la
 * parte comprimida, con un plano σ = a + b·x + c·y en equilibrio con N y sus momentos.
 * @returns {{ok, smax, smin, smed, contacto, sigma(x, y), a, b, c}}
 */
export function contacto(N, ex, ey, B, L, corrida = false) {
  const smed = N / (B * L);
  if (!(N > 0)) return { ok: false, smax: 0, smin: 0, smed: 0, contacto: 0, sigma: () => 0 };
  if (Math.abs(ex) >= B / 2 - 1e-6 || (!corrida && Math.abs(ey) >= L / 2 - 1e-6)) {
    return { ok: false, smax: Infinity, smin: 0, smed, contacto: 0, sigma: () => 0 };
  }
  if (corrida) {
    const ae = Math.abs(ex);
    if (ae <= B / 6) {
      const b = 12 * N * ex / (B ** 3);
      return { ok: true, convergido: true, residuo: 0, smax: smed * (1 + 6 * ae / B), smin: smed * (1 - 6 * ae / B), smed, contacto: 1,
               sigma: x => smed + b * x, a: smed, b, c: 0 };
    }
    const c = 3 * (B / 2 - ae), smax = 2 * N / c, s = Math.sign(ex);
    /* triángulo desde el borde cargado (x = s·B/2) hasta c hacia dentro */
    return { ok: true, convergido: true, residuo: 0, smax, smin: 0, smed, contacto: c / B,
             sigma: x => Math.max(smax * (1 - (s * B / 2 - x) * s / c), 0) };
  }
  if (Math.abs(ex) / B + Math.abs(ey) / L <= 1 / 6 + 1e-12) {
    const b = 12 * N * ex / (B ** 3 * L), c = 12 * N * ey / (B * L ** 3);
    const smax = smed + Math.abs(b) * B / 2 + Math.abs(c) * L / 2;
    return { ok: true, convergido: true, residuo: 0, smax, smin: smed - Math.abs(b) * B / 2 - Math.abs(c) * L / 2, smed, contacto: 1,
             sigma: (x, y) => smed + b * x + c * y, a: smed, b, c };
  }
  /* GT-01 · despegue: zona comprimida exacta. La base es el rectángulo y la zona que
     apoya, el polígono donde a + b·x + c·y > 0; sus momentos de área se integran de
     forma exacta (Green). Se itera la zona hasta que el plano no cambia y al final se
     comprueba el equilibrio con la propia zona: si no cierra, no se da por resuelto. */
  const rect = [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L / 2], [-B / 2, L / 2]];
  const zona = q => recortarSemiplano(rect, q);
  const resid = (q, M) => Math.max(Math.abs(q[0] * M.A + q[1] * M.Sx + q[2] * M.Sy - N) / N,
    Math.abs(q[0] * M.Sx + q[1] * M.Sxx + q[2] * M.Sxy - N * ex) / (N * B / 2),
    Math.abs(q[0] * M.Sy + q[1] * M.Sxy + q[2] * M.Syy - N * ey) / (N * L / 2));
  let p = [smed, 12 * N * ex / (B ** 3 * L), 12 * N * ey / (B * L ** 3)];
  let convergido = false, it = 0, residuo = Infinity, M = null;
  for (; it < 300; it++) {
    M = momentosPoligono(zona(p));
    if (!(M.A > 1e-12)) break;
    const q = resolver3([[M.A, M.Sx, M.Sy], [M.Sx, M.Sxx, M.Sxy], [M.Sy, M.Sxy, M.Syy]], [N, N * ex, N * ey]);
    if (!q) break;
    /* amortiguado si oscila: media con el anterior a partir de la iteración 50 */
    const w = it < 50 ? 1 : 0.5;
    const nuevo = q.map((v, k) => w * v + (1 - w) * p[k]);
    const cambio = Math.max(...nuevo.map((v, k) => Math.abs(v - p[k]) / Math.max(Math.abs(p[0]), 1e-9)));
    p = nuevo;
    if (cambio < 1e-12) { M = momentosPoligono(zona(p)); residuo = resid(p, M); convergido = residuo < 1e-6; break; }
  }
  if (!convergido) {
    if (M && M.A > 1e-12) residuo = resid(p, momentosPoligono(zona(p)));
    convergido = residuo < 1e-6;
  }
  if (!convergido) return { ok: false, convergido: false, residuo, iteraciones: it, smax: Infinity, smin: 0, smed,
                            contacto: 0, sigma: () => 0 };
  const sigma = (x, y) => Math.max(p[0] + p[1] * x + p[2] * y, 0);
  let smax = 0;
  for (const [x, y] of rect) smax = Math.max(smax, sigma(x, y));
  return { ok: true, convergido: true, residuo, iteraciones: it, smax, smin: 0, smed, contacto: M.A / (B * L), sigma,
           a: p[0], b: p[1], c: p[2] };
}

/* Parte del polígono (lista de vértices) donde q0 + q1·x + q2·y ≥ 0 (Sutherland–Hodgman). */
function recortarSemiplano(pol, q) {
  const f = ([x, y]) => q[0] + q[1] * x + q[2] * y;
  const out = [];
  for (let i = 0; i < pol.length; i++) {
    const P = pol[i], Q = pol[(i + 1) % pol.length], fp = f(P), fq = f(Q);
    if (fp >= 0) out.push(P);
    if ((fp >= 0) !== (fq >= 0)) {
      const t = fp / (fp - fq);
      out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
    }
  }
  return out;
}

/* Área y momentos de primer y segundo orden de un polígono simple (fórmulas de Green). */
function momentosPoligono(pol) {
  let A = 0, Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0;
  for (let i = 0; i < pol.length; i++) {
    const [x0, y0] = pol[i], [x1, y1] = pol[(i + 1) % pol.length];
    const k = x0 * y1 - x1 * y0;
    A += k; Sx += (x0 + x1) * k; Sy += (y0 + y1) * k;
    Sxx += (x0 * x0 + x0 * x1 + x1 * x1) * k; Syy += (y0 * y0 + y0 * y1 + y1 * y1) * k;
    Sxy += (x0 * y1 + 2 * x0 * y0 + 2 * x1 * y1 + x1 * y0) * k;
  }
  return { A: A / 2, Sx: Sx / 6, Sy: Sy / 6, Sxx: Sxx / 12, Syy: Syy / 12, Sxy: Sxy / 24 };
}

function resolver3(A, b) {
  const M = A.map((f, i) => [...f, b[i]]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-14) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k];
    }
  }
  return [M[0][3] / M[0][0], M[1][3] / M[1][1], M[2][3] / M[2][2]];
}

/* ---------------- hundimiento ---------------- */
/**
 * Presión de hundimiento (CTE DB SE-C, anejo F) de una cimentación B × L a la
 * profundidad D, con la resultante V excéntrica (eB, eL) y las horizontales HB y HL
 * (paralelas a B y a L).
 */
export function hundimientoZapata({ estratos, nf, D, B, L, eB = 0, eL = 0, V, HB = 0, HL = 0, corrida = false,
                                    empotramiento = false, suelo = null }) {
  const Bs = Math.max(B - 2 * Math.abs(eB), 0.01), Ls = corrida ? Infinity : Math.max(L - 2 * Math.abs(eL), 0.01);
  /* b el lado corto; la inclinación «B» es la del plano paralelo a él */
  const giro = !corrida && Ls < Bs;
  const b = giro ? Ls : Bs, l = giro ? Bs : Ls;
  const Hb = Math.abs(giro ? HL : HB), Hl = Math.abs(giro ? HB : HL);
  const area = corrida ? b : b * l;
  const s = suelo || estratoA(estratos, D + 0.01);
  const sigma = V / area;
  const rel = corrida ? 0 : b / l;
  const tB = V > 0 ? Hb / V : 0, tL = V > 0 ? Hl / V : 0;
  const conD = !!empotramiento && D >= 2;
  const aD = conD ? Math.atan(Math.min(D, 2 * b) / b) : 0;
  const casos = [];
  if (s.dr === 'coh' && +s.cu > 0) {
    const cu = +s.cu;
    const q0 = tensionPrevia(estratos, nf, D).total;
    const sc = 1 + 0.2 * rel;
    const ic = 0.5 * (1 + Math.sqrt(Math.max(1 - Math.hypot(Hb, Hl) / (area * cu), 0)));
    const dc = 1 + 0.34 * aD;
    const qh = (2 + Math.PI) * cu * sc * ic * dc + q0;
    casos.push({ fase: 'CP', und: true, qh, q0, Nc: 2 + Math.PI, Nq: 1, Ng: 0, sc, sq: 1, sg: 1, ic, iq: 1, ig: 1, dc, dq: 1,
                 FS: qh / sigma });
  }
  {
    const f = rad(+s.phi || 0), c = +s.c || 0;
    const Nq = Math.exp(Math.PI * Math.tan(f)) * Math.tan(Math.PI / 4 + f / 2) ** 2;
    const Nc = f > 0 ? (Nq - 1) / Math.tan(f) : 2 + Math.PI;
    const Ng = 1.5 * (Nq - 1) * Math.tan(f);
    const q0 = tensionPrevia(estratos, nf, D).efectiva;
    const gSum = (+s.gs || +s.g) - GW, z = nf - D;
    const gamma = z <= 0 ? gSum : z >= b ? +s.g : gSum + (z / b) * (+s.g - gSum);
    const sc = 1 + 0.2 * rel, sq = 1 + 1.5 * Math.tan(f) * rel, sg = 1 - 0.3 * rel;
    const iq = Math.max(1 - 0.7 * tB, 0) ** 3 * Math.max(1 - tL, 0), ig = Math.max(1 - tB, 0) ** 3 * Math.max(1 - tL, 0);
    const ic = Nq > 1 ? Math.max((iq * Nq - 1) / (Nq - 1), 0) : 1;
    const dq = conD && f > 0 ? 1 + 2 * Math.tan(f) * (1 - Math.sin(f)) ** 2 * aD : 1;
    const dc = conD ? 1 + 0.34 * aD : 1;
    const qh = c * Nc * sc * ic * dc + q0 * Nq * sq * iq * dq + 0.5 * b * gamma * Ng * sg * ig;
    casos.push({ fase: 'LP', und: false, qh, q0, gamma, Nc, Nq, Ng, sc, sq, sg, ic, iq, ig, dc, dq, FS: qh / sigma });
  }
  const peor = casos.reduce((a, k) => (k.FS < a.FS ? k : a));
  return { ...peor, casos, Bs: b, Ls: l, sigma, estrato: s.n, conD, tB, tL };
}

/* El estrato más débil a menos de 2·B* bajo la base: zapata ficticia en su techo,
   con la carga repartida 2:1 y el peso del terreno de por medio. */
function estratoDebil({ estratos, nf, D, B, L, corrida, V, HB, HL, eB, eL }) {
  const Bs = B - 2 * Math.abs(eB), Ls = corrida ? 1 : L - 2 * Math.abs(eL);
  const b = corrida ? Bs : Math.min(Bs, Ls);
  let techo = 0, peor = null;
  for (let i = 0; i < estratos.length; i++) {
    const e = +estratos[i].e || 0;
    if (techo > D + 0.01 && techo - D <= 2 * b) {
      const z = techo - D;
      const B2 = Bs + z, L2 = corrida ? 1 : Ls + z;
      const dW = (tensionPrevia(estratos, nf, techo).efectiva - tensionPrevia(estratos, nf, D).efectiva) * B2 * L2;
      const h = hundimientoZapata({ estratos, nf, D: techo, B: B2, L: L2, V: V + dW, HB, HL, corrida, suelo: estratos[i] });
      if (!peor || h.FS < peor.FS) peor = { ...h, z, B2, L2, nombre: estratos[i].n };
    }
    techo += e;
  }
  return peor;
}

/* ---------------- asiento ---------------- */
/* Δσz bajo el punto (px, py) de un rectángulo [x1, x2] × [y1, y2] con presión unidad,
   por superposición de esquinas (Holl). */
function influencia(px, py, x1, x2, y1, y2, z) {
  const f = (a, b) => Math.sign(a) * Math.sign(b) * tensionEsquina(1, Math.abs(a), Math.abs(b), z);
  return f(x2 - px, y2 - py) - f(x1 - px, y2 - py) - f(x2 - px, y1 - py) + f(x1 - px, y1 - py);
}

/**
 * Asiento de la zapata con la presión de contacto `sigma` (kPa, total en la base).
 * @returns {{puntos: {nombre, x, y, s}[], H, sChar, giroX, giroY}}  s en m
 */
export function asientoZapata({ estratos, nf, D, B, L, corrida, sigma, smed, m, rapido = false }) {
  const largo = corrida ? 20 * B : L;
  const inf = profundidadInfluencia({ q: smed, Bx: B, By: largo, D, estratos, nf, m });
  const H = inf.H;
  const s0D = tensionPrevia(estratos, nf, D).total;
  /* presión neta por celdas */
  const nx = corrida ? (rapido ? 12 : 24) : (rapido ? 8 : 16), ny = corrida ? 1 : (rapido ? 8 : 16);
  const celdas = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x1 = -B / 2 + i * B / nx, x2 = x1 + B / nx;
      const y1 = corrida ? -largo / 2 : -L / 2 + j * L / ny, y2 = corrida ? largo / 2 : y1 + L / ny;
      const q = Math.max(sigma((x1 + x2) / 2, corrida ? 0 : (y1 + y2) / 2) - s0D, 0);
      if (q > 0) celdas.push({ x1, x2, y1, y2, q });
    }
  }
  const puntos = corrida
    ? [['centro', 0, 0], ['característico', 0.37 * B, 0], ['borde x−', -B / 2, 0], ['borde x+', B / 2, 0]]
    : [['centro', 0, 0], ['característico', 0.37 * B, 0.37 * L], ['borde x−', -B / 2, 0], ['borde x+', B / 2, 0],
       ['borde y−', 0, -L / 2], ['borde y+', 0, L / 2]];
  /* GT4-07 (Auditoría VI): las subcapas se parten en los contactos entre estratos, para que una
     capa blanda fina entre dos puntos de cálculo cuente con su espesor (antes, con 60 subcapas
     iguales, una de 25 mm entre dos centros no aparecía y el asiento no cambiaba) */
  const nz = rapido ? 30 : 60;
  const cortes = [0];
  { let a = 0; for (const e of estratos) { a += +e.e || 0; const zr = a - D; if (zr > 1e-6 && zr < H - 1e-6) cortes.push(zr); } }
  cortes.push(H);
  const capas = [];
  for (let t = 0; t < cortes.length - 1; t++) {
    const z0 = cortes[t], z1 = cortes[t + 1], n = Math.max(1, Math.round(nz * (z1 - z0) / H)), dzt = (z1 - z0) / n;
    for (let k = 0; k < n; k++) {
      const z = z0 + (k + 0.5) * dzt, st = estratoA(estratos, D + z);
      const pre = tensionPrevia(estratos, nf, D + z).efectiva;
      const d = deformabilidad(st);
      capas.push({ z, dz: dzt, st, pre, Eoed: eoedSuelo(st, d.E, d.nu) });
    }
  }
  const res = puntos.map(([nombre, x, y]) => {
    let s = 0;
    for (const c of capas) {
      let ds = 0;
      for (const q of celdas) ds += q.q * influencia(x, y, q.x1, q.x2, q.y1, q.y2, c.z);
      const Cc = +c.st.Cc, e0 = +c.st.e0;
      if (Cc > 0 && e0 > 0 && c.pre > 0) {
        const Cs = +c.st.Cs > 0 ? +c.st.Cs : Cc / 6, OCR = Math.max(+c.st.OCR || 1, 1);
        const sp = OCR * c.pre, sf = c.pre + ds;
        const de = sf <= sp ? Cs * Math.log10(sf / c.pre) : Cs * Math.log10(sp / c.pre) + Cc * Math.log10(sf / sp);
        s += de / (1 + e0) * c.dz;
      } else {
        s += ds / c.Eoed * c.dz;
      }
    }
    return { nombre, x, y, s };
  });
  const v = n => (res.find(r => r.nombre === n) || {}).s;
  return { puntos: res, H, qn: inf.qn, sChar: v('característico'), sCentro: v('centro'),
           giroX: Math.abs(v('borde x+') - v('borde x−')) / B,
           giroY: corrida ? 0 : Math.abs(v('borde y+') - v('borde y−')) / L,
           consolidacion: estratos.some(s => +s.Cc > 0) };
}

/* ---------------- resultante en la base ---------------- */
/** Resultante en la base de un caso con los factores fG y fQ (conNQ: con el axil variable). */
export function resultante(cs, dims, fG, fQ, conNQ, extra) {
  const { B, L, h, corrida } = dims;
  const v = k => +cs[k] || 0;
  const Nc = fG * v('NG') + (conNQ ? fQ * v('NQ') : 0);
  const Hx = fG * v('HxG') + fQ * v('HxQ'), Hy = corrida ? 0 : fG * v('HyG') + fQ * v('HyQ');
  const Mx = fG * v('MxG') + fQ * v('MxQ') + Hx * h, My = corrida ? 0 : fG * v('MyG') + fQ * v('MyQ') + Hy * h;
  const N = Nc + (extra ? fG * extra.W - extra.U : 0);
  return { Nc, N, Hx, Hy, H: Math.hypot(Hx, Hy), Mx, My, ex: N > 0 ? Mx / N : Infinity, ey: N > 0 ? My / N : Infinity,
           B, L };
}

/* Pesos sobre la base: zapata, relleno y subpresión. */
function pesos(dims, m) {
  const { B, L, h, D, cx, cy, gR } = dims;
  const gc = +m.material.peso || 25;
  const Wz = B * L * h * gc;
  const Wr = Math.max(B * L - cx * cy, 0) * Math.max(D - h, 0) * gR;
  const U = GW * Math.max(D - (nfDe(m)), 0) * B * L;
  return { Wz, Wr, W: Wz + Wr, U };
}

/* ---------------- comprobaciones del terreno ---------------- */
/**
 * Lo geotécnico de una geometría, en todos los casos de carga.
 * @returns {{casos: object[], ok, peor: {...}}}
 */
export function verificarTerreno(m, dims, EX, o = {}) {
  const P = pesos(dims, m);
  const est = m.estratos, nf = nfDe(m);
  const ci = m.cimiento;
  const lim = 1 / EX.excentricidad;
  const casos = (m.cargas.casos || []).map(cs => {
    /* VI01 · GT4-12 (Auditoría VI): las combinaciones características de cada caso son G + Q, G sola
       (la acción variable puede faltar entera) y, como hasta ahora, G + Q sin el axil variable.
       Cada comprobación toma la pésima con sus propios N, H y M concomitantes: un axil variable
       negativo (tiro) reduce N en G + Q y ahora entra en el deslizamiento y el vuelco (antes se
       quitaba siempre el axil variable y un NQ < 0 resultaba favorable). */
    const conQ = resultante(cs, dims, 1, 1, true, P), sinQ = resultante(cs, dims, 1, 1, false, P);
    const soloG = resultante(cs, dims, 1, 0, false, P);
    const todas = [{ comb: 'G + Q', r: conQ }, { comb: 'G + Q sin el axil variable', r: sinQ }, { comb: 'G', r: soloG }];
    const variantes = todas.filter(x => x.r.N > 0);
    /* GT4-13: una combinación con N ≤ 0 levanta la zapata (pérdida de contacto): no cumple */
    const levanta = todas.filter(x => !(x.r.N > 0));
    /* GT4-13: si ninguna combinación comprime la base no hay nada que verificar: se dice */
    if (!variantes.length) {
      const nada = { r: conQ, T: { ok: false, smax: Infinity, smed: Infinity, contacto: 0 }, exc: Infinity, hund: null, util: Infinity, comb: 'G + Q' };
      return { caso: cs, conQ, sinQ, soloG, sinContacto: true, levanta, peorH: nada, peorE: nada, debil: null,
               desliz: { fase: 'LP', R: 0, H: conQ.H, FS: 0, N: Math.max(conQ.N, sinQ.N, soloG.N), A: 0, comb: 'G + Q' },
               vuelco: { FS: 0, FSx: 0, FSy: 0, comb: 'G + Q' }, P };
    }
    const ver = ({ r, comb }) => {
      const T = contacto(r.N, r.ex, r.ey, dims.B, dims.L, dims.corrida);
      const exc = dims.corrida ? Math.abs(r.ex) / dims.B : (EX.excentricidad === 6
        ? Math.abs(r.ex) / dims.B + Math.abs(r.ey) / dims.L : Math.max(Math.abs(r.ex) / dims.B, Math.abs(r.ey) / dims.L));
      let hund = null, util;
      if (ci.modo === 'admisible') {
        const sadm = +ci.sadm;
        util = Math.max(T.smax / (1.25 * sadm), T.smed / sadm);
      } else {
        hund = T.ok ? hundimientoZapata({ estratos: est, nf, D: dims.D, B: dims.B, L: dims.L, eB: r.ex, eL: r.ey, V: r.N,
          HB: r.Hx, HL: r.Hy, corrida: dims.corrida, empotramiento: ci.empotramiento }) : { FS: 0, qh: 0, casos: [] };
        util = EX.hund / Math.max(hund.FS, 1e-9);
      }
      return { r, T, exc, hund, util, comb };
    };
    const vs = variantes.map(ver);
    const peorH = vs.reduce((a, b) => (b.util > a.util ? b : a));
    const peorE = vs.reduce((a, b) => (b.exc > a.exc ? b : a));
    /* R63-01: el estrato débil, en cada combinación (antes solo en la pésima del estrato de
       apoyo, y la otra podía gobernar abajo) */
    let debil = null;
    if (ci.modo !== 'admisible' && ci.debil !== false) vs.filter(v => v.T.ok).forEach(v => {
      const d = estratoDebil({ estratos: est, nf, D: dims.D, B: dims.B, L: dims.L, corrida: dims.corrida, V: v.r.N,
                               HB: v.r.Hx, HL: v.r.Hy, eB: v.r.ex, eL: v.r.ey });
      if (d && (!debil || d.FS < debil.FS)) debil = { ...d, comb: v.comb };
    });
    /* deslizamiento, en cada combinación con su N, su H y su área eficaz */
    const sb = estratoA(est, dims.D + 0.01);
    const deslizDe = ({ r, comb }) => {
      const A = r.N > 0 ? Math.max(dims.B - 2 * Math.abs(r.ex), 0) * (dims.corrida ? 1 : Math.max(dims.L - 2 * Math.abs(r.ey), 0)) : 0;
      const ds = [];
      if (sb.dr === 'coh' && +sb.cu > 0) ds.push({ fase: 'CP', R: +sb.cu * A });
      ds.push({ fase: 'LP', R: Math.max(r.N, 0) * Math.tan(0.75 * rad(+sb.phi || 0)) });
      const dP = ds.reduce((a, b) => (b.R < a.R ? b : a));
      return { ...dP, H: r.H, FS: r.H > 1e-6 ? dP.R / r.H : Infinity, N: r.N, A, comb };
    };
    const desliz = todas.map(deslizDe).reduce((a, b) => (b.FS < a.FS - 1e-12 ? b : a));
    /* vuelco alrededor del borde: lo estabiliza el N de la misma combinación */
    const vuelcoDe = ({ r, comb }) => {
      const N = Math.max(r.N, 0);
      const FSx = Math.abs(r.Mx) > 1e-6 ? N * dims.B / 2 / Math.abs(r.Mx) : Infinity;
      const FSy = !dims.corrida && Math.abs(r.My) > 1e-6 ? N * dims.L / 2 / Math.abs(r.My) : Infinity;
      return { FS: Math.min(FSx, FSy), FSx, FSy, comb };
    };
    const vuelco = todas.map(vuelcoDe).reduce((a, b) => (b.FS < a.FS - 1e-12 ? b : a));
    return { caso: cs, conQ, sinQ, soloG, levanta, peorH, peorE, debil, desliz, vuelco, P };
  });
  const okCaso = c => !c.levanta.length && c.peorH.T.ok && c.peorH.util <= 1 + 1e-9 && c.peorE.exc <= lim + 1e-9
    && c.desliz.FS >= EX.desliz - 1e-9 && c.vuelco.FS >= EX.vuelco - 1e-9 && (!c.debil || c.debil.FS >= EX.hund - 1e-9);
  return { casos, P, ok: casos.every(okCaso), okCaso, lim };
}

/* GT4-08 (Auditoría VI): el asiento y el giro con la combinación casi permanente de cada caso;
   cada uno, el mayor de todos, con el caso que lo da (antes solo el caso de más axil, que
   olvidaba la excentricidad y dependía del orden de los casos). */
function asientoDe(m, dims, EX, P, rapido = false) {
  const u = GW * Math.max(dims.D - (nfDe(m)), 0);
  let peorS = null, peorG = null;
  for (const cs of (m.cargas.casos || [])) {
    const r = resultante(cs, dims, 1, EX.psi2, true, P);
    const T = contacto(r.N, r.ex, r.ey, dims.B, dims.L, dims.corrida);
    if (!T.ok) return null;
    /* la subpresión ya está descontada en N: la presión total en la base es N/A + u */
    const as = asientoZapata({ estratos: m.estratos, nf: nfDe(m), D: dims.D, B: dims.B, L: dims.L, corrida: dims.corrida,
                               sigma: (x, y) => T.sigma(x, y) + u, smed: T.smed + u, m: EX.m, rapido });
    const x = { ...as, caso: cs, r, T };
    if (!peorS || x.sChar > peorS.sChar + 1e-12) peorS = x;
    if (!peorG || Math.max(x.giroX, x.giroY) > Math.max(peorG.giroX, peorG.giroY) + 1e-12) peorG = x;
  }
  if (!peorS) return null;
  return { ...peorS, giroX: peorG.giroX, giroY: peorG.giroY, casoGiro: peorG.caso };
}

/* ---------------- armado ---------------- */
/**
 * Armado inferior de la zapata con las cargas de cálculo del pilar (sin los pesos,
 * que no flectan) y punzonamiento.
 */
export function armarZapata(m, dims, EX) {
  const mat = materialDe(m);
  const { B, L, h, cx, cy, corrida } = dims;
  const rec = mat.rec / 1000;
  const cm = cuantiasMinimas(mat.A.id);
  const diam = (mat.diametros && mat.diametros.length ? mat.diametros : [12, 16, 20, 25]).slice().sort((a, b) => a - b);
  const fyd = Math.min(mat.A.fyd, 400);                                  // tirante de bielas: ≤ 400 MPa (58.4.1.1)
  const vx = (B - cx) / 2, vy = corrida ? 0 : (L - cy) / 2;
  const rigida = Math.max(vx, vy) <= 2 * h + 1e-9;
  /* los casos de cálculo, el pésimo en cada dirección */
  /* GT4-12: γG·G + γQ·Q y γG·G sola (la variable puede faltar y su momento o su horizontal
     pueden ser favorables) */
  const casos = (m.cargas.casos || []).flatMap(cs => [[EX.gQ, true], [0, false]].map(([fQ, conNQ]) => {
    const r = resultante(cs, dims, EX.gG, fQ, conNQ, null);
    return { cs, r, T: contacto(r.N, r.ex, r.ey, B, L, corrida) };
  }));
  /* GT-01: un caso sin contacto resuelto no se aparta en silencio: bloquea el armado */
  if (!casos.length || casos.some(c => !c.T.ok)) return { ok: false, rigida,
    motivo: casos.some(c => c.T.convergido === false)
      ? 'el reparto de tensiones bajo la zapata no converge en algún caso de cálculo'
      : 'la resultante de cálculo sale de la zapata en algún caso' };
  /* integrales de la presión neta: resultante y momento más allá de una abscisa, por metro */
  const n = 60;
  const mas = (T, dir, x0, signo) => {
    /* dir 'x': franja de x0 al borde (signo +1 hacia +B/2); devuelve {R, M(xr)} por la anchura completa */
    const ext = dir === 'x' ? B / 2 : L / 2, otro = dir === 'x' ? L : B;
    let R = 0, Mx0 = 0;
    const a = signo > 0 ? x0 : -ext, bnd = signo > 0 ? ext : x0;
    const ds = (bnd - a) / n, dt = otro / (corrida && dir === 'x' ? 1 : n);
    for (let i = 0; i < n; i++) {
      const s = a + (i + 0.5) * ds;
      for (let j = 0; j < (corrida && dir === 'x' ? 1 : n); j++) {
        const t = -otro / 2 + (j + 0.5) * dt;
        const q = dir === 'x' ? T.sigma(s, corrida ? 0 : t) : T.sigma(t, s);
        R += q * ds * dt;
        Mx0 += q * ds * dt * Math.abs(s - x0);
      }
    }
    return { R, M: Mx0 };
  };
  const dir = (d, ancho, c, vuelo, lado) => {
    /* d (m) canto útil; ancho el de la zapata en perpendicular; c el pilar en esta dirección */
    let Td = 0, Md = 0, Vd = 0, R1 = 0, x1 = 0;
    for (const k of casos) {
      for (const sg of [1, -1]) {
        /* rígida: tirante con la resultante de media zapata, R1d·(x1 − 0,25·a)/(0,85·d) */
        const mitad = mas(k.T, lado, 0, sg);
        const xr = mitad.R > 0 ? mitad.M / mitad.R : 0;
        const T1 = mitad.R * Math.max(xr - 0.25 * c, 0) / (0.85 * d);
        if (T1 > Td) { Td = T1; R1 = mitad.R; x1 = xr; }
        /* flexible: momento en S1, a 0,15·c dentro de la cara del pilar */
        const s1 = sg * (c / 2 - 0.15 * c);
        const M1 = mas(k.T, lado, s1, sg).M;
        if (M1 > Md) Md = M1;
        /* cortante a un canto de la cara */
        const sv = sg * (c / 2 + d);
        if (Math.abs(sv) < (lado === 'x' ? B : L) / 2) Vd = Math.max(Vd, mas(k.T, lado, sv, sg).R);
      }
    }
    const AsMin = Math.max(cm.zapataCara * h * 1e6, minimaMecanica(d * 1000, mat.H, mat.A));      // mm²/m
    const fl = armaduraFlexion(Md / ancho, d * 1000, mat.H, mat.A);
    const AsCalc = rigida ? Td * 1000 / fyd / ancho : fl.As;                                     // mm²/m
    return { Td, Md, Vd, R1, x1, AsCalc, AsMin, As: Math.max(AsCalc, AsMin), flexOk: rigida || fl.ok, vuelo, ancho, c, d };
  };
  /* barras: las dos direcciones a una misma separación, gana la pareja con menos acero */
  const phiCanto = 16;
  const dX0 = h - rec - phiCanto / 2000, dY0 = h - rec - 1.5 * phiCanto / 1000;
  let X = dir(dX0, L, cx, vx, 'x');
  let Y = corrida ? null : dir(dY0, B, cy, vy, 'y');
  /* ¿cabe el anclaje con patilla de φ a separación s entre la cara del pilar y el borde? */
  const cabe = (D, p, s) => anclajeConPatilla(p, mat.H, mat.A, true, Math.min(D.AsCalc / areaPorMetro(p, s), 1)) / 1000
    <= D.vuelo - rec + 1e-9;
  /* GT2-30: se eligen barras con el canto útil supuesto (Ø16) y, con las elegidas, se rehacen
     las dos direcciones con su canto útil real (As, anclaje y cortante a un canto) hasta que la
     elección no cambia; antes la armadura necesaria se quedaba con el canto supuesto */
  const elegir = () => {
  let mejor = null;
  for (const anclado of [true, false]) {
    for (const s of SEPARACIONES.filter(x => x >= 10 && x <= 30)) {
      const px = diam.find(p => areaPorMetro(p, s) >= X.As && s * 10 - p >= 20 && (!anclado || cabe(X, p, s)));
      const py = corrida ? diam.find(p => areaPorMetro(p, s) >= Math.max(0.2 * areaPorMetro(px || 12, s), X.AsMin))
        : diam.find(p => areaPorMetro(p, s) >= Y.As && s * 10 - p >= 20 && (!anclado || cabe(Y, p, s)));
      if (!px || !py) continue;
    /* barras de las dos direcciones, 100/s por metro de la otra: (mx + my)·100/s·B·L */
    const peso = (masaBarra(px) + masaBarra(py)) * 100 / s * B * L * (s < 15 ? 1.04 : 1);
      if (!mejor || peso < mejor.peso - 1e-9 || (Math.abs(peso - mejor.peso) < 1e-9 && s > mejor.s)) mejor = { s, px, py, peso };
    }
    if (mejor) break;                                      // sin anclaje que quepa, la más ligera, y lo dirá la comprobación
  }
  return mejor;
  };
  let mejor = elegir();
  for (let it = 0; it < 4 && mejor; it++) {
    const dX = h - rec - mejor.px / 2000, dY = h - rec - mejor.px / 1000 - mejor.py / 2000;
    if (Math.abs(dX - X.d) < 1e-9 && (!Y || Math.abs(dY - Y.d) < 1e-9)) break;
    X = dir(dX, L, cx, vx, 'x');
    if (Y) Y = dir(dY, B, cy, vy, 'y');
    const otra = elegir();
    if (!otra) break;
    if (otra.px === mejor.px && otra.py === mejor.py && otra.s === mejor.s) { mejor = otra; break; }
    mejor = otra;
  }
  if (!mejor) return { ok: false, motivo: 'no hay barras que den la armadura necesaria', rigida, X, Y };
  /* la comprobación, siempre con el canto útil de las barras dispuestas */
  {
    const dX = h - rec - mejor.px / 2000, dY = h - rec - mejor.px / 1000 - mejor.py / 2000;
    if (Math.abs(dX - X.d) > 1e-9) X = dir(dX, L, cx, vx, 'x');
    if (Y && Math.abs(dY - Y.d) > 1e-9) Y = dir(dY, B, cy, vy, 'y');
  }
  const barrasX = { phi: mejor.px, s: mejor.s, As: areaPorMetro(mejor.px, mejor.s) };
  const barrasY = { phi: mejor.py, s: mejor.s, As: areaPorMetro(mejor.py, mejor.s) };
  /* cantos útiles reales: x abajo, y encima */
  X.d = h - rec - barrasX.phi / 2000;
  if (Y) Y.d = h - rec - barrasX.phi / 1000 - barrasY.phi / 2000;
  const comp = [];
  const unaDir = (D, b, nom) => {
    const ok = b.As >= D.As - 1e-6 && D.flexOk;
    comp.push({ g: 'armado', c: `Armadura ${nom}`, ok,
      v: (rigida ? `Td = ${f1(D.Td)} kN (bielas y tirantes)` : `Md = ${f1(D.Md)} kN·m en S1`)
        + ` · As nec ${Math.round(D.As)} mm²/m, dispuesta ${Math.round(b.As)} mm²/m (${'Ø' + b.phi} c/${String(b.s).replace('.', ',')})`,
      e: 'As ≥ As nec' });
    /* anclaje: con patilla, desde la cara del pilar hasta el borde */
    const lb = anclajeConPatilla(b.phi, mat.H, mat.A, true, Math.min(D.AsCalc / b.As, 1)) / 1000;
    const disp = D.vuelo - rec;
    comp.push({ g: 'armado', c: `Anclaje ${nom}`, ok: disp >= lb - 1e-9,
      v: `necesarios ${Math.round(lb * 1000)} mm con patilla, caben ${Math.round(disp * 1000)} mm`, e: 'lb,d ≤ vuelo' });
    if (!rigida) {
      const VRd = cortanteSinArmadura(D.d * 1000, b.As, mat.H) * D.ancho;
      D.VRd = VRd;
      comp.push({ g: 'armado', c: `Cortante a un canto, ${nom}`, ok: D.Vd <= VRd + 1e-9,
        v: `Vd = ${pareja(D.Vd, VRd, D.Vd <= VRd + 1e-9, 1).join(' kN frente a VRd,c = ')} kN`, e: 'sin armadura transversal' });
    }
    return lb;
  };
  X.lb = unaDir(X, barrasX, corrida ? 'transversal' : 'en x');
  if (Y) Y.lb = unaDir(Y, barrasY, 'en y');
  /* punzonamiento (aislada). GT2-29: en todos los casos de carga y manda el más desfavorable;
     antes solo el de más axil, y uno con algo menos de axil y mucho momento no se miraba */
  let punz = null;
  if (!corrida) {
    const dm = (X.d + Y.d) / 2;
    const rho = Math.sqrt(barrasX.As / (1000 * X.d * 1000) * barrasY.As / (1000 * Y.d * 1000));
    const deCaso = k => punzonamiento({ p: { x: 0, y: 0, bx: cx, by: cy }, VEd: k.r.N, M: { x: k.r.Mx, y: k.r.My },
      presion: (x, y) => k.T.sigma(x, y), pesoLosa: 0, dentro: (x, y) => Math.abs(x) <= B / 2 && Math.abs(y) <= L / 2,
      d: dm, h, rho, H: mat.H, phiCerco: 10, fyk: mat.A.fyk });
    const uso = z => Math.max(z.sinArmadura ? (z.vEd || 0) / Math.max(z.vRd || 0, 1e-9) : 1e3 + (z.vEd || 0),
                              z.vEd0 / Math.max(z.vRdMax, 1e-9));
    const todos = casos.map((k, i) => ({ k, i, z: deCaso(k) }));
    const g = todos.reduce((a, b) => (uso(b.z) > uso(a.z) ? b : a));
    punz = { ...g.z, caso: g.k.cs.n || ('caso ' + (g.i + 1)), nCasos: casos.length };
    const pOk = punz.sinArmadura && punz.vEd0 <= punz.vRdMax + 1e-9;
    comp.push({ g: 'armado', c: 'Punzonamiento', ok: pOk,
      v: punz.sinArmadura
        ? `vEd = ${pareja(punz.vEd || 0, punz.vRd || 0).join(' MPa frente a vRd,c = ')} MPa a ${f2(punz.a || 0)} m de la cara`
          + (punz.nCasos > 1 ? ` · ${punz.caso}` : '')
        : `vEd = ${f2(punz.vEd)} MPa supera vRd,c = ${f2(punz.vRd)} MPa: hace falta más canto` + (punz.nCasos > 1 ? ` · ${punz.caso}` : ''),
      e: 'sin armadura de punzonamiento' });
    comp.push({ g: 'armado', c: 'Compresión en la cara del pilar', ok: punz.vEd0 <= punz.vRdMax + 1e-9,
      v: `vEd,0 = ${pareja(punz.vEd0, punz.vRdMax, punz.vEd0 <= punz.vRdMax + 1e-9).join(' MPa frente a vRd,máx = ')} MPa`, e: 'biela comprimida' });
  }
  return { ok: comp.every(c => c.ok), comp, rigida, X, Y, barrasX, barrasY, punz, casos, mat, fyd };
}

export function materialDe(m) {
  const M = m.material, sust = [], v = lector(sust);                 // GT-17
  return { H: hormigon(M.hormigon), A: acero(M.acero), amb: ambiente(M.ambiente), rec: RECUBRIMIENTO_FIJO,   // R27: 50 mm siempre
           diametros: M.diametros, peso: v(M.peso, 25, 'material.peso'), sustituciones: sust };
}

/* ---------------- mediciones ---------------- */
export function medirZapata(dims, arm) {
  const { B, L, h, corrida } = dims;
  const rec = 0.05;
  const hormigon = B * L * h, limpieza = B * L * 0.10;
  const encofrado = corrida ? 2 * h : 2 * (B + L) * h;
  const partidas = [];
  let kg = 0;
  if (arm && arm.barrasX) {
    const pata = phi => Math.max(Math.min(h - 2 * rec, 12 * phi / 1000), 0);
    const add = (nombre, b, n, largo) => { const k = n * largo * masaBarra(b.phi); kg += k; partidas.push({ nombre, phi: b.phi, s: b.s, n, largo, kg: k }); };
    const bx = arm.barrasX, by = arm.barrasY;
    add(corrida ? 'Transversal, inferior' : 'Inferior en x', bx, corrida ? 100 / bx.s : Math.floor((L - 2 * rec) / (bx.s / 100)) + 1,
        B - 2 * rec + 2 * pata(bx.phi));
    add(corrida ? 'Reparto, inferior' : 'Inferior en y', by, corrida ? Math.floor((B - 2 * rec) / (by.s / 100)) + 1
      : Math.floor((B - 2 * rec) / (by.s / 100)) + 1, (corrida ? 1 : L - 2 * rec + 2 * pata(by.phi)));
  }
  const acero = kg * 1.10;
  return { hormigon, limpieza, encofrado, acero, partidas, cuantia: hormigon > 0 ? acero / hormigon : 0 };
}

export function costeZapata(dims, med, P = PRECIOS_ZAPATA) {
  const { B, L, D } = dims;
  const excavacion = (B + 0.5) * (dims.corrida ? 1 : L + 0.5) * (D + 0.10);
  const partes = { hormigon: med.hormigon * P.hormigon, limpieza: med.limpieza * P.limpieza, acero: med.acero * P.acero,
                   encofrado: med.encofrado * P.encofrado, excavacion: excavacion * P.excavacion };
  return { total: Object.values(partes).reduce((a, b) => a + b, 0), partes, excavacion };
}

/* ---------------- dimensionado automático ---------------- */
/* ¿Pasa todo lo del terreno (y el asiento, y el giro si se limita) con estas dimensiones?
   La búsqueda usa la malla rápida del asiento; la comprobación final, la completa. Un ancho
   que pasa justo con la rápida puede no pasar con la completa (25,5 frente a 25,0 mm): con
   «completo» se confirma con la malla de la comprobación final. */
function terrenoOk(m, dims, EX, completo = false) {
  const V = verificarTerreno(m, dims, EX);
  if (!V.ok) return { ok: false, V };
  const as = asientoDe(m, dims, EX, V.P, !completo);
  const giroOk = a => !(EX.giro > 0) || Math.max(a.giroX, a.giroY) <= 1 / EX.giro + 1e-12;
  const ok = !!as && as.sChar * 1000 <= EX.asiento + 1e-9 && giroOk(as);
  return { ok, V, as };
}

export function dimensionarZapata(m, EX) {
  const g = m.geom, corrida = g.tipo === 'corrida';
  const rel = corrida ? 1 : Math.max(+g.relacion || 1, 1);
  const dimsDe = (B, h) => geometriaZapata({ ...g, B, L: corrida ? 1 : Math.max(r5(B * rel), +g.cy + 0.3), h });
  const Bmin = r5(Math.max(+g.cx + 0.3, corrida ? 0.5 : 0.8));
  const alternativas = [];
  let hOk = null, subidas = 0, mejorCoste = Infinity, ultimo = null;
  for (let h = 0.40; h <= 2.0 + 1e-9; h = r5(h + 0.05)) {
    const D = Math.max(+g.D, h);
    const mm = { ...m, geom: { ...g, D } };
    /* el primer ancho que cumple el terreno: de 25 en 25 cm y afinando de 5 en 5 */
    let Bok = null;
    for (let B = Bmin; B <= 12 + 1e-9; B = r5(B + 0.25)) {
      if (terrenoOk(mm, dimsDe(B, h), EX).ok) { Bok = B; break; }
    }
    if (Bok === null) { ultimo = { h, B: 12 }; break; }
    for (let B = r5(Math.max(Bmin, Bok - 0.20)); B < Bok - 1e-9; B = r5(B + 0.05)) {
      if (terrenoOk(mm, dimsDe(B, h), EX).ok) { Bok = B; break; }
    }
    /* confirmación con la malla completa: si no llega, se ensancha de 5 en 5 cm */
    while (Bok <= 12 + 1e-9 && !terrenoOk(mm, dimsDe(Bok, h), EX, true).ok) Bok = r5(Bok + 0.05);
    if (Bok > 12 + 1e-9) { ultimo = { h, B: 12 }; break; }
    const dims = { ...dimsDe(Bok, h), D };
    const arm = armarZapata(mm, dims, EX);
    if (!arm.ok) {
      ultimo = { h, B: Bok };
      if (alternativas.length && ++subidas >= 3) break;
      continue;
    }
    const med = medirZapata(dims, arm);
    const coste = costeZapata(dims, med);
    alternativas.push({ B: dims.B, L: dims.L, h, D, coste: coste.total, hormigon: med.hormigon, acero: med.acero,
                        rigida: arm.rigida });
    if (hOk === null) hOk = h;
    if (coste.total < mejorCoste - 1e-9) { mejorCoste = coste.total; subidas = 0; } else if (++subidas >= 3) break;
    if (h >= hOk + 0.60 - 1e-9) break;
  }
  if (!alternativas.length) {
    return { ok: false, geom: ultimo ? { B: ultimo.B, L: corrida ? 1 : r5(ultimo.B * rel), h: ultimo.h } : null,
             motivo: 'No se ha encontrado una zapata que lo cumpla todo con hasta 12 m de ancho y 2 m de canto: '
               + 'revisa las cargas y el terreno, o piensa en una losa o en pilotes.' };
  }
  const k = alternativas.reduce((a, b) => (b.coste < a.coste - 1e-9 ? b : a));
  return { ok: true, geom: { B: k.B, L: k.L, h: k.h, D: k.D }, alternativas, elegida: alternativas.indexOf(k),
           precios: PRECIOS_ZAPATA };
}

/* ---------------- cálculo completo ---------------- */
export function calcularZapata(m) {
  /* GT-21: en la frontera del motor, sin cargas válidas no se calcula: error estructurado,
     nunca una excepción ni un «cumple» */
  const errCargas = erroresCargasZapata(m);
  if (errCargas.length) {
    return { modelo: m, ok: false, error: { codigo: 'CARGAS', mensajes: errCargas }, avisos: errCargas,
      comp: [{ g: 'terreno', c: 'Datos de las cargas', ok: false, noResuelto: true, v: errCargas.join(' '), e: 'casos de carga válidos' }],
      okTerreno: false, okAsiento: false, okArmado: false };
  }
  const EX = exigenciasZapata(m.normativa);
  const avisos = [...coeficientesZapata(m.normativa).avisos,   // GT-02: por debajo del CTE, se avisa
    ...avisosSustitucion(EX.sustituciones), ...avisosSustitucion(materialDe(m).sustituciones)];   // GT-17
  let dimsAuto = null;
  let g = m.geom;
  if (g.modo === 'auto') {
    dimsAuto = dimensionarZapata(m, EX);
    if (!dimsAuto.ok) {
      avisos.push(dimsAuto.motivo);
      if (!dimsAuto.geom) return { modelo: m, EX, ok: false, avisos, dims: dimsAuto };
    }
    g = { ...g, ...dimsAuto.geom };
  }
  const mm = { ...m, geom: g };
  const dims = geometriaZapata(g);
  const V = verificarTerreno(mm, dims, EX);
  const as = asientoDe(mm, dims, EX, V.P);
  const arm = armarZapata(mm, dims, EX);
  const med = medirZapata(dims, arm);
  const lim = V.lim;

  const comp = [];
  V.casos.forEach((c, i) => {
    const nom = (m.cargas.casos.length > 1 ? `${c.caso.n || 'Caso ' + (i + 1)} · ` : '');
    const H = c.peorH, T = H.T;
    /* GT4-13: ninguna combinación comprime la base */
    if (c.sinContacto) {
      comp.push({ g: 'terreno', c: nom + 'Contacto con el terreno', ok: false, noResuelto: true,
        v: `N = ${f1(c.desliz.N)} kN: la resultante no comprime la base en ninguna combinación (G + Q, G)`,
        e: 'N > 0' });
      return;
    }
    if (c.levanta.length) comp.push({ g: 'terreno', c: nom + 'Contacto con el terreno', ok: false,
      v: c.levanta.map(x => `${x.comb}: N = ${f1(x.r.N)} kN`).join(' · ') + ' · la resultante tira de la zapata',
      e: 'N > 0 en todas las combinaciones' });
    const cb = x => (x && x.comb && V.casos.some(k => !k.sinContacto) ? ` (${x.comb})` : '');   // combinación que gobierna
    const okE = c.peorE.exc <= lim + 1e-9;
    const [eT, eLT] = dims.corrida ? pareja(Math.abs(c.peorE.r.ex), dims.B / EX.excentricidad, okE) : pareja(c.peorE.exc, lim, okE);
    comp.push({ g: 'terreno', c: nom + 'Excentricidad', ok: okE,
      v: (dims.corrida ? `e = ${eT} m · B/${EX.excentricidad} = ${eLT} m`
        : EX.excentricidad === 6
          ? `eB/B + eL/L = ${eT} (eB ${f2(Math.abs(c.peorE.r.ex))} · eL ${f2(Math.abs(c.peorE.r.ey))} m)`
          : `e/B = ${eT} (eB ${f2(Math.abs(c.peorE.r.ex))} · eL ${f2(Math.abs(c.peorE.r.ey))} m)`) + cb(c.peorE),
      e: EX.excentricidad === 6 ? (dims.corrida ? 'toda la base comprimida' : '≤ 1/6 · núcleo central') : `≤ 1/${EX.excentricidad}` });
    if (m.cimiento.modo === 'admisible') {
      comp.push({ g: 'terreno', c: nom + 'Tensión sobre el terreno', ok: H.util <= 1 + 1e-9,
        v: `σmed ${arriba(T.smed, 1)} · σmáx ${arriba(T.smax, 1)} kPa · σadm ${f1(+m.cimiento.sadm)} kPa` + cb(H), e: 'σmed ≤ σadm · σmáx ≤ 1,25·σadm' });
    } else {
      const [hF, hE] = minimo(H.hund.FS, EX.hund, H.hund.FS >= EX.hund - 1e-9);
      comp.push({ g: 'terreno', c: nom + 'Hundimiento', ok: T.ok && H.hund.FS >= EX.hund - 1e-9,
        v: T.ok ? `FS = ${hF} · qh ${f1(H.hund.qh)} frente a ${f1(H.hund.sigma)} kPa en B* × L* = ${f2(H.hund.Bs)}`
          + (dims.corrida ? ' m' : ` × ${f2(H.hund.Ls)} m`) + (H.hund.fase === 'CP' ? ' (sin drenaje)' : '') + cb(H) : 'la resultante sale de la zapata' + cb(H),
        e: '≥ ' + hE,
        /* V11 (Auditoría VI): el criterio de corto plazo se mantiene y se declara */
        ...(H.hund.fase === 'CP' && nfDe(m) < dims.D ? { n: 'Sin drenaje: la presión de cálculo es la neta de subpresión y la resistencia, en tensiones totales (q0 total), criterio adoptado' } : {}) });
      if (c.debil) { const [dF, dE] = minimo(c.debil.FS, EX.hund, c.debil.FS >= EX.hund - 1e-9);
        comp.push({ g: 'terreno', c: nom + `Estrato inferior («${c.debil.nombre}»)`, ok: c.debil.FS >= EX.hund - 1e-9,
          v: `FS = ${dF} a ${f2(c.debil.z)} m bajo la base, reparto 2:1` + cb(c.debil), e: '≥ ' + dE }); }
    }
    if (c.desliz.H > 1e-6) { const [sF, sE] = minimo(c.desliz.FS, EX.desliz, c.desliz.FS >= EX.desliz - 1e-9);
      comp.push({ g: 'terreno', c: nom + 'Deslizamiento', ok: c.desliz.FS >= EX.desliz - 1e-9,
        v: `FS = ${sF} · resiste ${f1(c.desliz.R)} frente a ${f1(c.desliz.H)} kN` + (c.desliz.fase === 'CP' ? ' (sin drenaje)' : '') + cb(c.desliz),
        e: '≥ ' + sE }); }
    if (isFinite(c.vuelco.FS)) { const [vF, vE] = minimo(c.vuelco.FS, EX.vuelco, c.vuelco.FS >= EX.vuelco - 1e-9);
      comp.push({ g: 'terreno', c: nom + 'Vuelco', ok: c.vuelco.FS >= EX.vuelco - 1e-9, v: `FS = ${vF}` + cb(c.vuelco), e: '≥ ' + vE }); }
  });
  if (as) {
    const okA = as.sChar * 1000 <= EX.asiento + 1e-9, [aT, aL] = pareja(as.sChar * 1000, EX.asiento, okA, 1);
    comp.push({ g: 'asiento', c: 'Asiento', ok: okA, els: true,
      v: `${aT} mm en el punto característico (${f1(as.sCentro * 1000)} en el centro)`,
      e: `≤ ${aL} mm` });
    const giro = Math.max(as.giroX, as.giroY);
    /* GT-15: el giro es el de la propia zapata (asiento diferencial de sus bordes); solo si se fija un
       límite, que no da el CTE y se justifica en el proyecto */
    if (EX.giro > 0) comp.push({ g: 'asiento', c: 'Giro de la propia zapata', ok: giro <= 1 / EX.giro + 1e-12, els: true,
      v: giro > 1e-9 ? `1/${Math.floor(1 / giro + 1e-9)}` : 'sin giro', e: `≤ 1/${EX.giro}`,
      n: 'Diferencia de asiento entre bordes opuestos de esta zapata, dividida por su ancho. Límite: '
        + (EX.giroRef || 'fijado en el proyecto (sin justificación escrita)') });
    /* GT-15: la distorsión angular es entre apoyos: diferencia de asientos dividida por la luz */
    if (EX.vecino.luz > 0) {
      const dis = distorsionAngular(as.sChar * 1000, EX.vecino.asiento, EX.vecino.luz);
      comp.push({ g: 'asiento', c: 'Distorsión angular con el apoyo vecino', ok: dis <= 1 / EX.distorsion + 1e-12, els: true,
        v: dis > 1e-9 ? `1/${Math.floor(1 / dis + 1e-9)} · ${f1(as.sChar * 1000)} frente a ${f1(EX.vecino.asiento)} mm en ${f2(EX.vecino.luz)} m` : 'sin asiento diferencial',
        e: `≤ 1/${EX.distorsion}`, n: EX.distorsionRef });
    } else avisos.push('La distorsión angular entre apoyos (CTE DB SE-C, tabla 2.2) no se ha comprobado: falta la luz y el asiento del apoyo vecino (Criterios).');
  }
  (arm.comp || []).forEach(x => comp.push(x));
  if (!arm.comp) comp.push({ g: 'armado', c: 'Armado', ok: false, v: arm.motivo || 'sin armado', e: '—' });

  /* la ficha que se comparte con los otros módulos */
  const ficha = fichaDe(mm, dims, V, as, EX);
  if (dims.corrida === false && Math.max((dims.B - dims.cx) / 2, (dims.L - dims.cy) / 2) > 2 * dims.h) {
    avisos.push('La zapata es flexible (el vuelo pasa de dos veces el canto): se arma por flexión y se comprueban el '
      + 'cortante y el punzonamiento. El reparto lineal de tensiones es una simplificación para una zapata flexible.');
  }
  if (as && as.consolidacion) avisos.push('El asiento incluye la consolidación de los estratos con Cc: es el final, a largo plazo.');
  return { modelo: m, EX, dims, geom: g, dimsAuto, V, as, arm, med, comp, avisos, ficha,
           /* R30: el estado de servicio (asiento, giro, distorsión) no limita la valoración final */
           okTerreno: comp.filter(x => !x.els && x.g === 'terreno').every(x => x.ok),
           okAsiento: comp.filter(x => x.g === 'asiento').every(x => x.ok),   // informativo
           okArmado: comp.filter(x => !x.els && x.g === 'armado').every(x => x.ok),
           ok: comp.filter(x => !x.els).every(x => x.ok),
           okServicio: comp.filter(x => x.els).every(x => x.ok) };
}

/* ---------------- ficha compartida ---------------- */
/**
 * Lo que este cálculo puede dar a los otros módulos: el terreno (estratos y agua) y la
 * tensión admisible de la cimentación —la menor de la de hundimiento, qh/FS con el
 * ancho equivalente, y la que da el asiento admitido—, con el balasto equivalente.
 */
export function fichaDe(m, dims, V, as, EX) {
  let sadmH = null;
  if (m.cimiento.modo === 'admisible') sadmH = +m.cimiento.sadm;
  else {
    const fs = V.casos.map(c => c.peorH.hund).filter(h => h && h.qh > 0);
    if (fs.length) sadmH = Math.min(...fs.map(h => h.qh / EX.hund));
  }
  const smedQP = as ? as.T.smed + GW * Math.max(dims.D - (nfDe(m)), 0) : null;
  const sadmA = as && as.sChar > 0 ? smedQP * (EX.asiento / 1000) / as.sChar : null;
  const sadm = [sadmH, sadmA].filter(x => x > 0).reduce((a, b) => Math.min(a, b), Infinity);
  return {
    tipo: 'cimentacion-directa', origen: 'zapata', version: 1,
    nombre: [m.obra.obra, m.obra.elem].filter(Boolean).join(' · ') || 'Zapata',
    fecha: new Date().toISOString().slice(0, 10),
    zapata: { tipo: dims.corrida ? 'corrida' : 'aislada', B: dims.B, L: dims.corrida ? null : dims.L, D: dims.D },
    sadm: isFinite(sadm) ? Math.floor(sadm) : null,
    sadmHundimiento: sadmH ? Math.floor(sadmH) : null,
    sadmAsiento: sadmA ? Math.floor(sadmA) : null,
    asientoAdmisible: EX.asiento,
    balasto: as && as.sChar > 0 ? Math.round(smedQP / as.sChar) : null,
    estratos: m.estratos.map(s => ({ ...s })),
    nf: nfDe(m),
  };
}
