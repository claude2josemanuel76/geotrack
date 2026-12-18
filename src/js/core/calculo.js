/* ============================================================
   HINCA Suite · Núcleo de cálculo
   ------------------------------------------------------------
   Todo el motor trabaja sobre un objeto "modelo" (ver proyecto.js).
   No depende del DOM: se puede ejecutar en Node para pruebas.
   ============================================================ */
import { lector, avisosSustitucion } from './valores.js';
import { k0Suelo } from './suelos.js';
import { resolverDenso } from './algebra.js';
import { filtracion, FS_UPL } from './filtracion.js';
import { coeficientesPantalla } from './coeficientes.js';
import { presionesGEO5, analizarFaseGEO5, analizarGEO5, perfilDiscreto, coefZanjaGEO5 } from './geo5.js';
import { PERFILES, GRADO_POR_FY, perfilPorNombre,
         discretosDe, discretoPorNombre } from './catalogos.js';
import { calcularTirantes, kranzAlargando } from './anclaje.js';
import { calcularCodales } from './codal.js';
import { calcularAtado } from './atado.js';
import { abajo, arriba, pareja, minimo } from './formato.js';
import { SIN_AGUA } from './agua.js';
import { medicion } from './medicion.js';
import { vRdTablestaca, vRdElemento, comprobarLey } from './cortante.js';
import { TOL } from './tolerancia.js';                 // V13: solo el error numérico
export { SIN_AGUA };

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
  /* con los criterios de GEO5 hacen falta además la pasiva detrás y la activa delante,
     para la contrapresión del pie */
  const g5 = inp.geo5 || null;
  const ppR = g5 ? new Float64Array(n) : null, paE = g5 ? new Float64Array(n) : null;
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
    if (g5) {
      const dq = und ? (T && T.forma === 'talud' ? gT * z * Math.tan(rad(T.beta)) : sobrecargaTerreno(T, gT, z, 0))
        : sobrecargaTerreno(T, gT, z, L.phi);
      const r = presionesGEO5({ L, und, svR: svR[i], svE: svE[i], sigT, sigE: i >= iH ? sigE : 0, dq, q: inp.q, g5, alfa: inp.alfa,
                                beta: T && T.forma === 'talud' ? T.beta : 0 });
      pa[i] = r.pa;
      pp[i] = i >= iH ? r.pp : 0;
      ppR[i] = r.ppR; paE[i] = i >= iH ? r.paE : 0;
      uw[i] = und ? 0 : Math.max(uR - uI, 0);
    } else if (und) {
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
  return { n, iH, pa, pp, uw, svR, svE, stR, stE, fase, ppR, paE };
}

/* ============================================================
   2 · Empotramiento por equilibrio límite
   Sin apoyos  → momentos respecto de la punta, +20 % (Blum).
   Con apoyos  → momentos respecto del apoyo más bajo, +10 %.
   ============================================================ */
function pivote(inp, D) {
  return inp.apoyos.length ? inp.apoyos[inp.apoyos.length - 1].z : inp.H + D;
}
/* GT4-02 (Auditoría VI): integración exacta entre las cotas reales. Las presiones son lineales
   entre los puntos de la rejilla (DZ) y el brazo es lineal: Simpson en cada tramo es exacto. El
   límite inferior H + D no tiene por qué caer en la rejilla, y el pasivo empieza en la cota real
   de excavación H (no en el punto de la rejilla más próximo): su perfil, que se acumula desde iH,
   se lee a la profundidad z − H bajo el fondo. Antes, con sumas de rectángulos y las cotas
   redondeadas a 0,02 m, con H = 1,009 salía D = 0,697 y FS 1,46 < 1,5. */
const interp = (a, x, n) => {
  if (x <= 0) return a[0];
  if (x >= n - 1) return a[n - 1];
  const i = Math.floor(x), t = x - i;
  return a[i] + (a[i + 1] - a[i]) * t;
};
function integrarLineal(fz, br, z0, z1) {
  if (!(z1 > z0)) return 0;
  let s = 0;
  const cortes = [z0];
  for (let k = Math.floor(z0 / DZ) + 1; k * DZ < z1 - 1e-12; k++) cortes.push(k * DZ);
  cortes.push(z1);
  for (let j = 1; j < cortes.length; j++) {
    const a = cortes[j - 1], b = cortes[j], m = (a + b) / 2, h = b - a;
    s += h / 6 * (fz(a) * br(a) + 4 * fz(m) * br(m) + fz(b) * br(b));
  }
  return s;
}
export function momentos(P, inp, D, f) {
  const zT = Math.min(inp.H + D, (P.n - 1) * DZ), H = Math.min(inp.H, zT);
  const anc = inp.apoyos.length > 0, zp = pivote(inp, D);
  const br = z => (anc ? (z - zp) : (zp - z));
  /* en un punto de la rejilla, el lado de arriba del salto (pa + uw son continuas salvo en los
     cambios de estrato, que ya se reparten así en la rejilla) */
  const act = z => interp(P.pa, z / DZ, P.n) + interp(P.uw, z / DZ, P.n);
  const pas = z => interp(P.pp, P.iH + (z - inp.H) / DZ, P.n) * f;
  return { Md: integrarLineal(act, br, 0, zT), Mr: integrarLineal(pas, br, H, zT) };
}
export function resolverD(P, inp, f) {
  const g = D => { const m = momentos(P, inp, D, f); return m.Mr - inp.FS * m.Md; };
  if (g(inp.Dmax) < 0) return null;
  /* Con apoyos, g(D) puede cambiar de signo más de una vez: hay que quedarse con el
     ÚLTIMO cambio de signo, que es el equilibrio con sentido físico. */
  /* GT2-12: 400 tramos exactos de 0,02 m a Dmax, con el último punto en Dmax (antes el
     barrido empezaba en 0,02 y se quedaba un tramo corto: una raíz ahí daba 0,05 m) */
  const D0 = 0.02, N = 400, paso = (inp.Dmax - D0) / N;
  let lo = null, hi = null, ant = g(D0);
  for (let k = 1; k <= N; k++) {
    const D = k === N ? inp.Dmax : D0 + k * paso, v = g(D);
    if (ant < 0 && v >= 0) { lo = D0 + (k - 1) * paso; hi = D; }
    ant = v;
  }
  if (lo === null) return 0.05;               // g ≥ 0 en todo el recorrido: estable sin empotramiento, rige el mínimo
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
  if (E.Vmax != null) E.Vmax *= g;                       // 3.13.9: el cortante también es de cálculo
  if (Array.isArray(E.Ms)) E.Ms = E.Ms.map(x => x * g);
  if (Array.isArray(E.Vs)) E.Vs = E.Vs.map(x => x * g);
  if (Array.isArray(E.ps)) E.ps = E.ps.map(x => x * g);
  if (Array.isArray(E.reacciones)) E.reacciones = E.reacciones.map(r => ({ ...r, R: r.R * g }));
  return E;
}

/* ---------- leyes de esfuerzos en voladizo (integración directa) ---------- */
export function esfuerzosVoladizo(P, inp, D0, f) {
  const iT = Math.min(Math.round((inp.H + D0) / DZ), P.n - 1);
  const net = new Float64Array(iT + 1);
  for (let i = 0; i <= iT; i++) net[i] = (P.pa[i] + P.uw[i]) - (i >= P.iH ? P.pp[i] * f / inp.FS : 0);
  let V = 0, M = 0, Mmax = 0, zMmax = 0, Vmax = 0;
  /* Vs: en cada punto guardado, el cortante de mayor valor absoluto del tramo desde el
     anterior (con su signo), integrado al paso DZ: la ley de momentos solo se guarda
     cada 5 pasos y su pendiente media se queda corta donde la presión cambia deprisa */
  const zs = [], Ms = [], ps = [], Vs = [];
  let Vt = 0;
  /* GT4-01 (Auditoría VI): integración exacta para una presión lineal entre puntos (trapecios en
     V y su momento en M). Antes, V += net·DZ en cada punto contaba un paso de más (con 100 kPa,
     +2 kN/m en cualquier altura) y M iba retrasado medio paso */
  for (let i = 0; i <= iT; i++) {
    if (i > 0) {
      const a = net[i - 1], b = net[i];
      M += V * DZ + (2 * a + b) * DZ * DZ / 6;
      V += (a + b) / 2 * DZ;
    }
    Vmax = Math.max(Vmax, Math.abs(V));
    if (Math.abs(V) > Math.abs(Vt)) Vt = V;
    if (Math.abs(M) > Math.abs(Mmax)) { Mmax = M; zMmax = i * DZ; }
    if (i % 5 === 0 || i === iT) { zs.push(i * DZ); Ms.push(M); ps.push(net[i]); Vs.push(Vt); Vt = 0; }
  }
  return { Mmax: Math.abs(Mmax), zMmax, Vmax, zs, Ms, ps, Vs, reacciones: [] };
}

/* ============================================================
   3 · Viga sobre apoyo elástico (Winkler) con apoyos múltiples
   Muelles elastoplásticos bajo el fondo + codales/anclajes como
   muelles de gran rigidez a las cotas indicadas.
   fsPasivo = FS aplicado al pasivo (1 para servicio, FS para ELU).
   ============================================================ */
/* GT-12: el sistema se resuelve con el solucionador común, que detecta la singularidad */
function gauss(K, F) {
  const r = resolverDenso(K, F);
  gauss.ultimo = r;
  return r.x;
}

/* GT-08: iteraciones máximas del modelo de Winkler (se puede bajar en las pruebas para forzar el agotamiento) */
export const OPC_WINKLER = { maxIt: 80 };
export function winkler(inp, estratos, P, D, EI, fsPasivo = 1, fAncho = 1) {
  const L = inp.H + D, n1 = 30, n2 = 54;
  /* GT2-15: cada apoyo, en su cota real: se añade como nudo de la malla (antes se llevaba al
     nudo más próximo, a hasta H/60 de su sitio); si cae a menos de 5 mm de un nudo, ese nudo */
  const zl = [];
  for (let i = 0; i <= n1; i++) zl.push(inp.H * i / n1);
  for (let i = 1; i <= n2; i++) zl.push(inp.H + D * i / n2);
  for (const a of inp.apoyos || []) {
    const z = +a.z;
    if (Number.isFinite(z) && z > 0 && z < L && !zl.some(x => Math.abs(x - z) < 0.005)) zl.push(z);
  }
  zl.sort((p, q) => p - q);
  const nn = zl.length, N = nn - 1, nd = 2 * nn;
  const N1 = zl.findIndex(x => Math.abs(x - inp.H) < 1e-9);
  const zn = Float64Array.from(zl), le = new Float64Array(N);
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
      const K0 = Math.max(k0Suelo(Lz, 1 - Math.sin(rad(Lz.phi))), 0.3);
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
  let conv = false, its = 0, residuo = Infinity, singular = false;
  for (let it = 0; it < OPC_WINKLER.maxIt; it++) {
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
    if (!gauss.ultimo.ok) { singular = true; residuo = gauss.ultimo.residuo; break; }   // GT-12: sin solución fiable
    let dmax = 0;
    for (let i = 0; i < nn; i++) { const yn = 0.4 * y[i] + 0.6 * u[2*i]; dmax = Math.max(dmax, Math.abs(yn - y[i])); y[i] = yn; }
    residuo = dmax;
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
  let V = 0, M = 0, Mmax = 0, zMmax = 0, VmaxW = 0;
  const zs = [], Ms = [], ps = [], v = [], Vs = [];
  for (let i = 0; i < nn; i++) {
    if (i > 0) M += V * le[i - 1];
    /* Vs[i]: el cortante del tramo (i − 1) → i, el que da la pendiente entre Ms[i − 1] y
       Ms[i]: así cortante y momento son del mismo tramo (3.13.11; antes iba un tramo
       adelantado y en un apoyo se juntaba el cortante de un lado con el momento del otro) */
    zs.push(zn[i]); Ms.push(M); ps.push(pe[i]); v.push(y[i] * 1000); Vs.push(i > 0 ? V : 0);
    V -= reac[i];
    V += pe[i] * trib[i];
    if (Math.abs(M) > Math.abs(Mmax)) { Mmax = M; zMmax = zn[i]; }
    if (i < nn - 1) VmaxW = Math.max(VmaxW, Math.abs(V));
  }
  let vMax = 0, zvMax = 0;
  for (let i = 0; i < nn; i++) if (Math.abs(v[i]) > Math.abs(vMax)) { vMax = v[i]; zvMax = zn[i]; }

  return {
    z: zs, v, zs, Ms, ps, Vs, Vmax: VmaxW, L,
    vHead: v[0], vMax, zMax: zvMax,
    Mmax: Math.abs(Mmax), zMmax,
    reacciones: apoyos.map(a => ({ z: a.zReal, tipo: a.tipo, R: a.R, activo: a.activo })),
    plast: nMu ? nPl / nMu : 0, conv, its, residuo, singular, Vfin: V,
    /* el modelo elastoplástico pierde representatividad cuando casi todo el
       empotramiento ha plastificado o el movimiento es desproporcionado */
    fiable: (nMu ? nPl / nMu : 0) <= 0.60 && Math.abs(vMax) / 1000 <= 0.02 * inp.H && conv,
  };
}

/* ---------- reparto de cargas entre apoyos por áreas tributarias ----------
   Método simple de las bielas: cada apoyo recoge el empuje comprendido entre
   los puntos medios de los vanos contiguos; el tramo inferior llega al fondo
   de excavación. Es el reparto que se emplea habitualmente para dimensionar
   codales y vigas riostras en excavaciones apuntaladas por fases.
   Con rotula (el foso), el tramo entre el último apoyo y el fondo se toma
   como vano simplemente apoyado entre ese apoyo y una rótula en el fondo de
   la excavación: el apoyo recoge el empuje de ese tramo ponderado por
   (H − z)/(H − z_apoyo) y el resto lo lleva el terreno bajo el fondo. Es la
   hipótesis habitual de los métodos de presión aparente; sin ella el único
   nivel de un recinto cargaba con todo el empuje de la altura excavada. */
export function repartoTributario(P, inp, rotula = false) {
  const ap = inp.apoyos;
  if (!ap.length) return [];
  const lim = [0];
  for (let i = 0; i < ap.length - 1; i++) lim.push((ap[i].z + ap[i + 1].z) / 2);
  lim.push(inp.H);
  return ap.map((a, i) => {
    const i1 = Math.round(lim[i] / DZ), i2 = Math.min(Math.round(lim[i + 1] / DZ), P.n - 1);
    let R = 0;
    const ult = rotula && i === ap.length - 1 && inp.H > a.z + 1e-6;
    const ia = Math.round(a.z / DZ);
    for (let k = i1; k <= i2; k++) {
      const f = ult && k > ia ? Math.max(0, (inp.H - k * DZ) / (inp.H - a.z)) : 1;
      R += (P.pa[k] + P.uw[k]) * DZ * f;
    }
    return { z: a.z, tipo: a.tipo, R, desde: lim[i], hasta: lim[i + 1], rotula: !!(rotula && i === ap.length - 1) };
  });
}

/* ============================================================
   4 · Estabilidad global · Bishop simplificado
   Superficies circulares que pasan por debajo de la punta.
   ============================================================ */
/**
 * FS de Bishop simplificado de un círculo (GT-06: con su convergencia).
 * @param {{maxIt?:number, tol?:number, rebanadas?:boolean}} o  iteraciones máximas (200),
 *   tolerancia |F(FS) − FS| (1e-4) y si se devuelven las rebanadas (para comprobarlo aparte)
 * @returns {object|null}  {FS, …, convergido, iteraciones, residuo}; null si el círculo no es válido
 */
/* GT2-17: la tensión vertical a una profundidad; por debajo del perfil calculado se sigue con
   el gradiente del último tramo (el peso de la capa más honda) en vez de quedarse constante,
   para que el FS de un círculo no dependa de hasta dónde llega el perfil */
export function tensionEn(st, n, z) {
  const i = Math.round(z / DZ);
  if (i <= 0) return st[0];
  if (i < n) return st[i];
  const g = n > 1 ? (st[n - 1] - st[n - 2]) / DZ : 0;
  return st[n - 1] + g * (z - (n - 1) * DZ);
}
export function bishopFS(inp, estratos, P, xc, yc, R, ns, o = {}) {
  const maxIt = o.maxIt || 200, tol = o.tol || 1e-4;
  const H = inp.H;
  const a = R*R - yc*yc;                if (a <= 0) return null;
  const b2 = R*R - (yc+H)*(yc+H);       if (b2 <= 0) return null;
  const x1 = xc - Math.sqrt(a), x2 = xc + Math.sqrt(b2);
  if (!(x1 < -0.05) || !(x2 > 0.05)) return null;
  const bw = (x2 - x1) / ns; if (bw <= 0) return null;
  /* GT4-03 (Auditoría VI): la pantalla (x = 0, donde el terreno salta de 0 a −H) es siempre una
     interfaz entre rebanadas: cada lado se reparte por separado, en tantas rebanadas como le
     tocan por su anchura. Antes una rebanada podía montar sobre la pantalla y tomar el peso de un
     solo lado. La cohesión actúa sobre la longitud exacta del arco de cada rebanada. */
  const nI = Math.max(1, Math.round(ns * (-x1) / (x2 - x1))), nD = Math.max(1, ns - nI);
  const cortes = [];
  for (let k = 0; k <= nI; k++) cortes.push(x1 + (0 - x1) * k / nI);
  for (let k = 1; k <= nD; k++) cortes.push(x2 * k / nD);
  const ang = x => Math.asin(Math.max(-1, Math.min(1, (x - xc) / R)));
  const sl = [];
  for (let k = 0; k < cortes.length - 1; k++) {
    const xa = cortes[k], xb = cortes[k + 1], bw = xb - xa;
    const x = (xa + xb) / 2, dx = x - xc, s2 = R*R - dx*dx;
    const arco = R * Math.abs(ang(xb) - ang(xa));
    if (s2 <= 0) return null;
    const yb = yc - Math.sqrt(s2), ysup = x < 0 ? 0 : -H, zb = -yb;
    if (ysup - yb <= 0.01) continue;
    /* detrás del muro, el terreno por encima de la coronación pesa sobre la
       rebanada (su resistencia no se cuenta: del lado de la seguridad) */
    const W = bw * (x < 0 ? tensionEn(P.stR, P.n, zb) + (inp.gT || 0) * alturaTerreno(inp.terreno, -x) : tensionEn(P.stE, P.n, zb));
    const Lz = estratoEn(estratos, zb);
    const und = (P.fase === 'CP' && Lz.dr === 'coh' && Lz.cu > 0);
    const c = und ? Lz.cu : Lz.c, ph = und ? 0 : Lz.phi;
    const zw = x < 0 ? inp.nfT : inp.H + inp.nfI;
    const u = und ? 0 : Math.max(0, zb - zw) * GW;
    // α positivo cuando la base desciende en el sentido del deslizamiento (giro antihorario)
    const sa = -dx / R, ca = Math.sqrt(Math.max(1 - sa*sa, 1e-6));
    if (ca < 0.18) continue;
    sl.push({ b: bw, W, c, tp: Math.tan(rad(ph)), u, sa, ca, arco });
  }
  if (sl.length < 6) return null;
  let mot = 0; sl.forEach(q => mot += q.W * q.sa);
  if (mot <= 0.1) return null;
  let FS = 1.5, residuo = Infinity, it = 0, convergido = false;
  const extra = () => (o.rebanadas ? { rebanadas: sl } : {});
  for (; it < maxIt; it++) {
    let res = 0;
    for (const q of sl) {
      const ma = Math.max(q.ca + q.sa * q.tp / FS, 0.20);
      res += (q.c * q.arco * q.ca + (q.W - q.u * q.b) * q.tp) / ma;    // c·b → c·arco·cos α (GT4-03)
    }
    const nf = res / mot;
    residuo = Math.abs(nf - FS);
    if (residuo < tol) { FS = nf; convergido = true; it++; break; }
    FS = 0.5 * FS + 0.5 * nf;
    /* GT-05/GT-26: fuera de [0,05, 25] el círculo no se descarta. Por encima, su FS es una
       cota inferior (muy estable); por debajo, es un colapso y tiene que poder ser el pésimo.
       Son resultados acotados, no convergidos a una cifra, y así se marcan. */
    if (FS > 25) return { FS, xc, yc, R, x1, x2, acotado: 'alto', cota: 25, convergido: true, iteraciones: it + 1, residuo, ...extra() };
    if (FS < 0.05) return { FS: Math.max(nf, 0), xc, yc, R, x1, x2, acotado: 'colapso', cota: 0.05, convergido: true, iteraciones: it + 1, residuo, ...extra() };
  }
  /* GT-06: agotadas las iteraciones sin converger, el círculo se devuelve marcado; la
     búsqueda no lo toma como pésimo */
  return { FS, xc, yc, R, x1, x2, convergido, iteraciones: it, residuo, ...extra() };
}
/* Direcciones de la búsqueda por patrones: centro (x, y) y holgura del radio. */
const DIRS_CIRCULO = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/* GT-14 · Dominio de la búsqueda (círculos de Bishop por debajo de la punta):
     centros xc ∈ [−9·e·H/4, 9·e·H/4] cada H/4 (x = 0 en la pantalla),
     alturas yc ∈ [H/5, 13·e·H/5] sobre la coronación cada H/5,
     radios del tangente a la punta al +30 %, de 5 en 5 %.
   e = 1 de partida. Si el pésimo afinado cae en el borde (a menos de un paso), se amplía
   el dominio al doble (e = 2 y luego 4). Si sigue en el borde, el resultado no es fiable.
   Solo hay mecanismos circulares que pasan bajo la punta; los no circulares (cuñas por
   una capa débil) no se buscan y así se dice. */
export const DOMINIO_GLOBAL = { nx: 9, ny: 13, nr: 7, pasoR: 0.05, ampliaciones: [1, 2, 4] };
export function estabilidadGlobal(inp, estratos, P, D, o = {}) {
  let r = null;
  const amp = o.ampliaciones || DOMINIO_GLOBAL.ampliaciones;
  for (let i = 0; i < amp.length; i++) {
    r = buscarGlobal(inp, estratos, P, D, o, amp[i]);
    if (!r) return null;
    r.ampliaciones = i;
    if (!r.enBorde) break;
  }
  if (r.enBorde) r.fiable = false;
  r.hipotesis = 'Círculos de Bishop bajo la punta; no se buscan mecanismos no circulares';
  return r;
}
function buscarGlobal(inp, estratos, P, D, o, e) {
  const H = Math.max(inp.H, 1), toe = inp.H + D, Dm = DOMINIO_GLOBAL;
  const fino = o.resolucion || 1;
  /* GT2-05: también los radios se amplían con el dominio */
  const NX = Math.round(Dm.nx * e * fino), NY = Math.round(Dm.ny * e * fino), NR = Math.round((Dm.nr - 1) * e * fino) + 1;
  const dx0 = H / 4 / fino, dy0 = H / 5 / fino, dr0 = Dm.pasoR / fino;
  const xMax = NX * dx0, yMax = NY * dy0;
  let best = null; const todos = []; let noConv = 0, minNoConv = Infinity;
  for (let ix = -NX; ix <= NX; ix++) {
    const xc = ix * dx0;
    for (let iy = 1; iy <= NY; iy++) {
      const yc = H / 5 + (iy - 1) * dy0;
      const Rmin = Math.sqrt(xc*xc + (yc+toe)*(yc+toe));
      for (let ir = 0; ir < NR; ir++) {
        const r = bishopFS(inp, estratos, P, xc, yc, Rmin * (1 + dr0*ir) + 0.05, 40, o);
        if (!r) continue;
        if (!r.convergido) { noConv++; minNoConv = Math.min(minNoConv, r.FS); continue; }   // GT-06: no puede ser el pésimo
        todos.push(r);
        if (!best || r.FS < best.FS) best = r;
      }
    }
  }
  if (!best) return null;
  todos.sort((a, b) => a.FS - b.FS);
  /* La malla sola se queda gruesa: el pésimo cae entre sus nudos y el FS salía hasta
     un 3 % alto. Se afina alrededor de los tres mejores círculos con una búsqueda por
     patrones (el paso se divide por dos seis veces), sin salir de la zona explorada:
     centros por encima de H/5 y círculos que pasan por debajo de la punta. */
  /* GT2-05: el afinado no sale del dominio explorado (antes solo se limitaba por abajo): si el
     pésimo quiere salir, se queda en el borde y la búsqueda se amplía */
  const yTop = H / 5 + (NY - 1) * dy0, fMax = dr0 * (NR - 1);
  const ev = (xc, yc, f) => (yc < H / 5 - 1e-9 || yc > yTop + 1e-9 || Math.abs(xc) > xMax + 1e-9 || f < 0 || f > fMax + 1e-9 ? null
    : bishopFS(inp, estratos, P, xc, yc, Math.sqrt(xc * xc + (yc + toe) * (yc + toe)) * (1 + f) + 0.05, 40, o));
  const afinados = todos.slice(0, 3).map(c0 => {
    const Rm = Math.sqrt(c0.xc * c0.xc + (c0.yc + toe) * (c0.yc + toe));
    let p = { xc: c0.xc, yc: c0.yc, f: Math.max(0, (c0.R - 0.05) / Rm - 1) }, mejor = c0;
    let sx = H / 8, sy = H / 10, sf = 0.025;
    for (let k = 0; k < 6; k++) {
      for (let vuelta = 0, mejora = true; mejora && vuelta < 40; vuelta++) {
        mejora = false;
        for (const [dx, dy, df] of DIRS_CIRCULO) {
          const q = { xc: p.xc + dx * sx, yc: p.yc + dy * sy, f: p.f + df * sf };
          const r = ev(q.xc, q.yc, q.f);
          if (r && !r.convergido) { noConv++; minNoConv = Math.min(minNoConv, r.FS); }
          if (r && r.convergido && r.FS < mejor.FS - 1e-6) { p = q; mejor = r; mejora = true; }
        }
      }
      sx /= 2; sy /= 2; sf /= 2;
    }
    return mejor;
  });
  /* los otros círculos que se dibujan, sin repetir el pésimo */
  const lista = [...afinados, ...todos].sort((a, b) => a.FS - b.FS);
  const distintos = [];
  for (const c of lista) {
    if (distintos.some(d => Math.abs(d.xc - c.xc) < H / 20 && Math.abs(d.yc - c.yc) < H / 20 && Math.abs(d.R - c.R) < 0.02 * d.R)) continue;
    distintos.push(c);
    if (distintos.length >= 4) break;
  }
  /* GT-06: si algún círculo sin converger iba por debajo del pésimo, el pésimo no es fiable */
  const fiable = !(minNoConv < distintos[0].FS);
  /* GT-14: ¿el pésimo afinado está en el borde del dominio? */
  const c = distintos[0];
  const fC = (c.R - 0.05) / Math.sqrt(c.xc * c.xc + (c.yc + toe) * (c.yc + toe)) - 1;
  const enBorde = Math.abs(c.xc) >= xMax - dx0 / 2 - 1e-9 || c.yc >= yMax + H / 5 - dy0 - dy0 / 2 - 1e-9
    || fC >= fMax - dr0 / 2 - 1e-9;
  return { crit: distintos[0], otros: distintos.slice(1, 4), n: todos.length, noConv, fiable,
           minNoConv: isFinite(minNoConv) ? minNoConv : null, enBorde,
           dominio: { xMin: -xMax, xMax, yMin: H / 5, yMax: H / 5 + (NY - 1) * dy0, radio: `tangente a la punta a +${Math.round(100 * dr0 * (NR - 1))} %`, escala: e } };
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

/**
 * La tablestaca aguanta la ley de cálculo E: flexión y, desde 3.13.7, cortante con
 * su interacción (cortante.js). Así el dimensionado automático no elige un perfil
 * que luego no pase el cortante.
 */
export function aguantaTablestaca(t, E, inp, sadmT) {
  const cap = capacidad(t, inp.grado, sadmT, inp.gM);
  if (cap.M < E.Mmax) return false;
  const VT = vRdTablestaca(t, inp.fyT, sadmT);
  return comprobarLey(E, VT.VRd, cap.M, 1, VT.fAlma).cumple;
}

/* ============================================================
   7 · Análisis de una fase completa
   ============================================================ */
export function analizarFase(inp, estratos, fase, sadmT, sadmC) {
  const P = perfilEmpujes(inp, estratos, fase);
  if (inp.geo5) return analizarFaseGEO5(inp, estratos, fase, sadmT, sadmC, P);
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
  tab.cand = PERFILES.filter(t => aguantaTablestaca(t, E, inp, sadmT))
                     .sort((a, b) => a.peso - b.peso);

  /* Elementos hincados discretos: carriles o perfiles metálicos. Los dos se
     comportan igual —el terreno arquea entre ellos— y el catálogo los da con
     los mismos campos, así que el cálculo es el mismo. */
  const carriles = discretosDe(inp.familia).map(c => {
    const fDe = s => fDiscreto(inp, c, s);
    /* Si con una separación el ancho eficaz del pasivo no da para equilibrar, se
       prueba más apretada: al juntar los elementos el pasivo eficaz crece hasta
       valer el de una pantalla continua. Solo si tampoco hay equilibrio en el
       mínimo constructivo de 0,30 m la sección no sirve. */
    const out = separacionDiscreto(c, inp, sadmC, s => {
      const f = fDe(s), d0 = resolverD(P, inp, f);
      if (!d0) return null;
      const E = inp.apoyos.length === 0
        ? esfuerzosVoladizo(P, inp, d0, f)
        : winkler(inp, estratos, P, Math.max(k * d0, Math.max(0.2 * inp.H, 1)), 2.1 * c.Ix / Math.max(s, 0.3), inp.FS, f);
      if (E.conv === false) return null;              // GT-08: sin converger no es solución
      /* 3.14 (decisión del usuario, 2026-12-11): la hinca mínima constructiva también en los
         carriles y perfiles, como en la tablestaca, la verificación y la comprobación de fases */
      return { D: Math.max(k * d0, Dmin), E };
    }, fDe);
    if (!out) return { c, viable: false };
    const hin = hincabilidad(inp, estratos, P, out.L, (2 * c.h + 2 * c.b) / 1000, c.A / 1e4);
    const nud = Math.ceil(inp.Lm / out.s) + 1;
    return { c, viable: true, ...out, hin, nCarr: nud, kgTot: nud * out.L * c.kg };
  });

  return { fase, P, ok: true, tab, carriles, pH: P.pa[P.iH] + P.uw[P.iH] };
}

/**
 * Ancho eficaz de un elemento discreto a la separación s, dividido por s: bajo el fondo,
 * mín(3·b, s)/s, o el coeficiente de reducción que calcula GEO5 con sus criterios.
 */
export function fDiscreto(inp, c, s) {
  const b = c.b / 1000;
  return inp.geo5 ? coefZanjaGEO5(b, s) : Math.min(3 * b, s) / s;
}

/**
 * Separación de un elemento discreto (carril o perfil): la mayor entre 0,30 m y la máxima
 * admitida con la que su sección aguanta, s·M(s) ≤ W·σadm. Al separarlos baja el ancho
 * eficaz y sube el momento por metro, así que se busca por bisección; la iteración de punto
 * fijo de antes oscilaba cuando el momento crece deprisa con la separación (estratos
 * blandos bajo el fondo) y devolvía una separación con la hinca de otra.
 * @param analiza  s => {D, E} | null, el análisis con el ancho eficaz de esa separación
 * @returns {{s, D, L, M, Mm, f, E}|null}  null si no hay equilibrio ni a 0,30 m; si la
 *          sección no aguanta ni a 0,30 m, el resultado a 0,30 m (para avisar)
 */
export function separacionDiscreto(c, inp, sadmC, analiza, fDe) {
  const cap = c.W * sadmC / 1000;
  const VE = vRdElemento(c, inp.fyC, sadmC), VRd = VE.VRd;   // kN por elemento (3.13.7)
  const ev = s => {
    const A = analiza(s);
    if (!A) return null;
    const E = aValorDeCalculo(A.E, inp.gAccion);
    return { s, D: A.D, L: inp.H + A.D, M: E.Mmax * s, Mm: E.Mmax, f: fDe(s), E };
  };
  const aguanta = r => !!r && r.M <= cap * TOL && comprobarLey(r.E, VRd, cap, r.s, VE.fAlma).cumple;
  const sMin = 0.30, sMax = Math.max(+inp.sMaxAdm || sMin, sMin);
  let lo = ev(sMin);
  if (!lo || !aguanta(lo)) return lo;
  const tope = ev(sMax);
  if (aguanta(tope)) return tope;
  let a = sMin, b = sMax;
  while (b - a > 0.005) {
    const m = (a + b) / 2, r = ev(m);
    if (aguanta(r)) { a = m; lo = r; } else b = m;
  }
  return lo;
}

/* ============================================================
   7 bis · Verificación de una solución dada
   ------------------------------------------------------------
   En vez de dimensionar, el redactor fija la longitud (y, en
   carriles y perfiles, la separación) y el programa comprueba:
   la hinca que haría falta frente a la dada, el factor sobre el
   pasivo que se alcanza con ella, los esfuerzos y todo lo que
   depende de la longitud (global, sifonamiento, fondo, vertical,
   hincabilidad). Con apoyos, los esfuerzos se recalculan con la
   hinca dada; en voladizo, el momento de Blum no depende de ella.
   ============================================================ */
/** Con los criterios de GEO5 (voladizo): el mayor FS con el que la hinca Dv basta. */
export function fsAlcanzadoGEO5(P, inp, Dv) {
  const basta = FS => { const A = analizarGEO5(P, { ...inp, FS }); return !!A && A.D <= Dv + 1e-9; };
  if (!basta(0.3)) return 0;
  let lo = 0.3, hi = 20;
  if (basta(hi)) return hi;
  for (let k = 0; k < 28; k++) { const m = (lo + hi) / 2; basta(m) ? lo = m : hi = m; }
  return lo;
}

/** El mayor divisor del pasivo con el que la hinca D0 basta (equilibrio de momentos). */
export function fsAlcanzado(P, inp, D0, f = 1) {
  const basta = FS => { const d = resolverD(P, { ...inp, FS }, f); return d !== null && d <= D0 + 1e-9; };
  if (!basta(0.3)) return 0;
  let lo = 0.3, hi = 20;
  if (basta(hi)) return hi;
  for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; basta(m) ? lo = m : hi = m; }
  return lo;
}

/**
 * Elemento discreto (carril o perfil) a separación s y hinca Dv dadas, en todas las fases.
 * @returns {object}  como los de analizarFase, con verif: {Dnec, equilibrio}
 */
export function verificarDiscreto(c, A, inp, estratos, s, Dv) {
  const f = fDiscreto(inp, c, s);
  const k = factorSobreempotramiento(inp), Dmin = Math.max(0.20 * inp.H, 1.00);
  let Dnec = 0, Mm = 0, E = null, equilibrio = true, fGob = null;
  for (const a of A.filter(x => x.ok)) {
    if (inp.geo5) {
      const G = analizarGEO5(perfilDiscreto(a.P, f), inp);
      if (!G) { equilibrio = false; Dnec = Infinity; continue; }
      Dnec = Math.max(Dnec, G.D);
      const Ef = aValorDeCalculo(G.E, inp.gAccion);
      if (!E || Ef.Mmax > Mm) { E = Ef; Mm = Ef.Mmax; fGob = a; }
      continue;
    }
    const d0 = resolverD(a.P, inp, f);
    if (!d0) equilibrio = false;
    Dnec = Math.max(Dnec, d0 ? Math.max(k * d0, Dmin) : Infinity);
    /* sin equilibrio de Blum, el modelo de Winkler sigue dando esfuerzos con la hinca dada */
    const Ef = aValorDeCalculo(inp.apoyos.length === 0 && d0
      ? esfuerzosVoladizo(a.P, inp, d0, f)
      : winkler(inp, estratos, a.P, Dv, 2.1 * c.Ix / s, inp.FS, f), inp.gAccion);
    if (Ef.conv === false) equilibrio = false;        // GT-08: sin converger no hay equilibrio
    if (!E || Ef.Mmax > Mm) { E = Ef; Mm = Ef.Mmax; fGob = a; }
  }
  const L = inp.H + Dv;
  if (!E) E = { Mmax: Infinity, zMmax: 0, zs: [], Ms: [], ps: [], reacciones: [] };
  const hin = hincabilidad(inp, estratos, (fGob || A.find(x => x.ok)).P, L, (2 * c.h + 2 * c.b) / 1000, c.A / 1e4);
  const nud = Math.ceil(inp.Lm / s) + 1;
  return { c, viable: true, s, D: Dv, L, M: Mm * s, Mm, f, E, hin, nCarr: nud, kgTot: nud * L * c.kg,
           verif: { Dv, Dnec, equilibrio, Dmin, f } };
}

/**
 * GT2-45 y GT2-07 · La solución adoptada (perfil o elemento discreto, separación e hinca)
 * comprobada en cada situación: equilibrio con la hinca adoptada, momento y cortante con
 * su interacción. Una situación sin solución no es favorable.
 * @returns {{fase, ok, motivo?, M?, MRd?, V?, VRd?}[]}
 */
export function comprobarFases(R, A, inp, estratos, conApoyos) {
  const carril = R.elemento === 'carril', mj = R.mejorCarril, t = R.gob && R.gob.tab.perfil;
  return A.map(a => {
    if (!a.ok) return { fase: a.fase, ok: false, motivo: 'sin equilibrio de la pantalla' };
    if (carril) {
      if (!mj) return { fase: a.fase, ok: false, motivo: 'sin elemento' };
      const vd = verificarDiscreto(mj.c, [a], inp, estratos, mj.s, R.D);
      const sadmC = inp.fyC / inp.gM, MRd = mj.c.W * sadmC / 1000, VE = vRdElemento(mj.c, inp.fyC, sadmC);
      const eq = vd.verif.equilibrio && vd.verif.Dnec <= R.D + 0.005;
      const cV = comprobarLey(vd.E, VE.VRd, MRd, mj.s, VE.fAlma);
      const okM = vd.M <= MRd * TOL;
      return { fase: a.fase, ok: eq && okM && cV.cumple, eq, M: vd.M, MRd, V: cV.VEd, VRd: VE.VRd, okM, okV: cV.cumple, reacciones: vd.E.reacciones || [],
               motivo: !eq ? 'la hinca adoptada no da equilibrio' : !okM ? 'momento' : !cV.cumple ? 'cortante' : '' };
    }
    if (!t) return { fase: a.fase, ok: false, motivo: 'sin perfil' };
    const sadmT = inp.fyT / inp.gM;
    const E = conApoyos && a !== R.gob
      ? aValorDeCalculo(winkler(inp, estratos, a.P, R.D, R.EIt, inp.FS), inp.gAccion)
      : a === R.gob ? R.gob.tab.E : a.tab.E;
    const cap = capacidad(t, inp.grado, sadmT, inp.gM), VT = vRdTablestaca(t, inp.fyT, sadmT);
    const eq = R.modoVerif ? a.tab.D <= R.D + 0.005 || a === R.gob : a.tab.D <= R.D + 0.005;
    const conv = E.conv !== false;
    const okM = cap.M >= E.Mmax * 0.9995;
    const cV = comprobarLey(E, VT.VRd, cap.M, 1, VT.fAlma);
    return { fase: a.fase, ok: eq && conv && okM && cV.cumple, eq, M: E.Mmax, MRd: cap.M, V: cV.VEd, VRd: VT.VRd, okM, okV: cV.cumple, reacciones: E.reacciones || [],
             motivo: !eq ? 'la hinca adoptada no da equilibrio' : !conv ? 'el modelo no converge' : !okM ? 'momento' : !cV.cumple ? 'cortante' : '' };
  });
}

/* ---------- altura libre máxima con la tablestaca elegida ----------
   M2-08: con los mismos predicados resistentes del cálculo: el momento frente a MRd y el
   cortante con su interacción (comprobarLey, cortante.js) si se da cortante = {VRd, fAlma}; una
   altura sin equilibrio tampoco vale. Devuelve la altura, qué la limita y el alcance: la
   estabilidad global, el sifonamiento y el fondo no se comprueban aquí y no se afirman. */
/**
 * 3.21.0 · Las situaciones que se calculan. Con estratos cohesivos, corto plazo (sin drenaje, cu)
 * y largo plazo (drenado); sin ellos, solo la drenada. Si el redactor declara la obra provisional
 * de corta duración (hip.cortaDuracion), con cohesivos se calcula solo el corto plazo: es una
 * decisión suya, que la nota de cálculo deja escrita y que debe justificar (duración de la obra
 * frente a la consolidación del terreno). Sin cohesivos la opción no cambia nada.
 */
export const fasesCalculo = (hayCoh, inp) => (hayCoh ? (inp && inp.cortaDuracion ? ['CP'] : ['CP', 'LP']) : ['LP']);

export function alturaMaxima(inp, estratos, Mcap, hayCoh, EI = 2.1 * 20000, cortante = null) {
  const fases = fasesCalculo(hayCoh, inp);
  const falla = H => {
    const i2 = { ...inp, H, Dmax: Math.max(25, 5 * H),
      apoyos: inp.apoyos.filter(a => a.z < H * 0.95) };
    for (const f of fases) {
      const P = perfilEmpujes(i2, estratos, f), d0 = resolverD(P, i2, 1);
      if (!d0) return 'equilibrio';
      const E = i2.apoyos.length === 0
        ? esfuerzosVoladizo(P, i2, d0, 1)
        : winkler(i2, estratos, P, Math.max(factorSobreempotramiento(i2) * d0, Math.max(0.2 * H, 1)), EI, i2.FS);
      if (E.Mmax > Mcap) return 'momento';
      if (cortante && !comprobarLey(E, cortante.VRd, Mcap, 1, cortante.fAlma).cumple) return 'cortante';
    }
    return '';
  };
  const alcance = 'resistencia de la tablestaca (momento' + (cortante ? ' y cortante' : '') + ') y equilibrio; '
    + 'sin estabilidad global, sifonamiento ni fondo';
  let lo = 0.3, hi = Math.max(inp.H * 2 + 3, 6);
  if (falla(lo)) return null;
  let gobierna = falla(hi);
  if (!gobierna) return { H: null, gobierna: '', alcance, mayorQue: hi };
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; const g = falla(m); if (!g) lo = m; else { hi = m; gobierna = g; } }
  return { H: Math.floor(lo * 20) / 20, gobierna, alcance };    // a múltiplos de 5 cm, del lado seguro
}
/** La altura sola (lo que había hasta 3.13): solo con el momento. */
export function alturaMax(inp, estratos, Mcap, hayCoh, EI = 2.1 * 20000, cortante = null) {
  const r = alturaMaxima(inp, estratos, Mcap, hayCoh, EI, cortante);
  return r ? r.H : null;
}

/* ============================================================
   8 · Exigencias normativas y dictamen
   ============================================================ */
/**
 * El enfoque 1 exige que la misma pantalla cumpla las dos combinaciones: la longitud
 * es la mayor de las dos, la separación (carriles) la menor y la tablestaca la más
 * resistente. La combinación que pedía otra cosa se rehace con esa solución, como en
 * una verificación. Si la longitud la ha dado el redactor, se respeta y solo se iguala
 * la tablestaca.
 */
function igualarEnfoque1(modelo, mc, c1, c2, opciones) {
  let cs = [c1, c2];
  if (!c1.gob || !c2.gob || c1.elemento !== c2.elemento) return cs;
  const H = c1.inp.H, carril = c1.elemento === 'carril';
  const Vf = modelo.verif || {};
  const deUsuario = !!Vf.activa && +Vf.L > H;
  const L = deUsuario ? +Vf.L : H + Math.max(...cs.map(c => c.D));
  const sep = carril && !deUsuario
    ? Math.max(0.30, Math.floor(Math.min(...cs.map(c => c.mejorCarril.s)) * 20 + 1e-9) / 20) : null;
  const propias = cs.map(c => c.D);
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    let perfil = null;
    if (!carril && !(modelo.acero || {}).perfil) {
      const [p1, p2] = cs.map(c => c.gob.tab.perfil);
      if (p1 && p2 && p1.nom !== p2.nom) perfil = (cs[0].gob.tab.cap.M >= cs[1].gob.tab.cap.M ? p1 : p2).nom;
    }
    const rehacer = cs.map(c => (!deUsuario && Math.abs(H + c.D - L) > 0.005)
      || (sep != null && Math.abs(c.mejorCarril.s - sep) > 0.001)
      || (perfil != null && c.gob.tab.perfil.nom !== perfil));
    if (!rehacer.some(Boolean)) break;
    cs = cs.map((c, i) => {
      if (!rehacer[i]) return c;
      const m = mc(c.EX.da);
      const m2 = { ...m, verif: deUsuario ? m.verif : { activa: true, L, s: sep },
                   acero: perfil ? { ...m.acero, perfil } : m.acero };
      const otra = cs[1 - i].EX.da;
      const R = calcularUna(m2, { ...opciones, unaSola: true,
        porEnfoque1: deUsuario ? null : { Dpropia: propias[i], otra } });
      if (!R.gob) return c;
      R.modelo = m;
      if (deUsuario && perfil) R.avisos.push('Enfoque 1: las dos combinaciones se comprueban con la misma tablestaca, '
        + perfil + ', la más resistente de las que pide cada una.');
      return R;
    });
  }
  return cs;
}

/** Gobierna la combinación con más incumplimientos y, en empate, la de
    mayor hinca. Cumplir exige cumplir en las dos. */
function envolventeEnfoque1(c1, c2, originales = [c1, c2]) {
  const falla = R => !R || !R.gob ? 99
    : R.dic.R.filter(x => !x.els && !x.info && !x.off && !x.recom && !x.ok).length;
  const prof = R => (R && R.D) || 0;
  /* a igualdad de incumplimientos, la que pedía más hinca por sí misma */
  const [o1, o2] = originales;
  const peor = (falla(c2) > falla(c1) || (falla(c2) === falla(c1) && prof(o2) > prof(o1))) ? c2 : c1;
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
  const fD = x => x.toFixed(2).replace('.', ',');
  if (Math.abs(prof(o1) - prof(o2)) > 0.005 && Math.abs(prof(c1) - prof(c2)) <= 0.005) {
    const larga = prof(o2) > prof(o1) ? o2 : o1, corta = larga === o1 ? o2 : o1;
    R.avisos.push('Enfoque 1 de EN 1997: gobierna la combinación ' + peor.EX.da + '. La ' + larga.EX.da + ' pide D = '
      + fD(prof(larga)) + ' m y la ' + corta.EX.da + ', ' + fD(prof(corta)) + ' m: las dos se comprueban con la misma '
      + 'pantalla, D = ' + fD(prof(R)) + ' m' + (peor.EX.da !== larga.EX.da ? ', y se presenta la ' + peor.EX.da
        + ' porque tiene más comprobaciones sin cumplir' : '') + '.');
  } else {
    R.avisos.push('Enfoque 1 de EN 1997: gobierna la combinación ' + peor.EX.da
      + ' (D = ' + fD(prof(peor)) + ' m frente a ' + fD(prof(otra)) + ' m de la ' + otra.EX.da + ').');
  }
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
   · EN 1997: un LSD con los juegos A, M y R normalizados. Va siempre
     junto con el Eurocódigo 3: los esfuerzos de cálculo del enfoque
     (mayorados con su γG) comprueban el perfil con UNE-EN 1993-5,
     Mc,Rd = W·fy/γM0 con γM0 = 1,00 (5.1 y 5.2.2), sin más margen
     sobre el acero, que el margen ya está en las acciones.
   ============================================================ */

const A1 = { gG: 1.35, gQ: 1.50 };
const A2 = { gG: 1.00, gQ: 1.30 };
const M1 = { gPhi: 1.00, gC: 1.00, gCu: 1.00 };
const M2 = { gPhi: 1.25, gC: 1.25, gCu: 1.40 };
const R1 = { gR: 1.00 }, R2 = { gR: 1.40 }, R3 = { gR: 1.00 };

/* GT-10 · Edición y Anejo Nacional, y el enfoque de cada comprobación. La estabilidad global
   no se hace con el enfoque de la pantalla: el Anejo Nacional español fija para ella el
   enfoque 3 (A2 + M2 + R3); con los enfoques 1 y 2 de EN 1997-1 sería A2 + M2 + R1 o
   A1 + M1 + R2 con γR;e = 1,1 (tabla A.14). Sifonamiento y levantamiento, como HYD/UPL
   (2.4.7.4 y 2.4.7.5, tablas A.15 a A.17). */
export const EC7_EDICION = 'UNE-EN 1997-1:2016 (EN 1997-1:2004 + A1:2013) con su Anejo Nacional';
export const EC7_GLOBAL = {
  '1': { ...A2, ...M2, gRe: 1.0, nombre: 'enfoque 1, combinación 2 (A2 + M2 + R1)' },
  '2': { ...A1, ...M1, gRe: 1.1, nombre: 'enfoque 2 (A1 + M1 + R2, γR;e = 1,1)' },
  '3': { ...A2, ...M2, gRe: 1.0, nombre: 'enfoque 3 (A2 + M2 + R3), el del Anejo Nacional' },
};
export const ENFOQUES_EC7 = {
  '1':   { nombre: 'Enfoque 1 · ambas combinaciones', combinaciones: ['1-1', '1-2'] },
  '1-1': { ...A1, ...M1, ...R1, nombre: 'Enfoque 1, combinación 1 (A1 + M1 + R1)' },
  '1-2': { ...A2, ...M2, ...R1, nombre: 'Enfoque 1, combinación 2 (A2 + M2 + R1)' },
  '2':   { ...A1, ...M1, ...R2, nombre: 'Enfoque 2 (A1 + M1 + R2)' },
  '3':   { ...A2, ...M2, ...R3, nombre: 'Enfoque 3 (A2 + M2 + R3)' },
};

const SIN_MINORAR = { gPhi: 1, gC: 1, gCu: 1, gG: 1, gQ: 1, gR: 1 };

/* GT-17: los coeficientes se leen con registro: ausente → por defecto anotado; inválido → sustituido y avisado */
export function exigencias(nor) {
  const sust = [];
  const EX = exigenciasDe(nor, lector(sust));
  EX.sustituciones = sust;
  return EX;
}
function exigenciasDe(nor, nz) {
  const sen = !!nor.sensibles, des = nor.des;
  const marco = nor.marco || 'cte';

  /* --- criterios fijados a mano --- */
  if (marco === 'man') return {
    ...SIN_MINORAR, ...nor, marco: 'man', manual: true, teoria: 'asd',
    ref: 'Criterios fijados manualmente por el redactor',
  };

  /* --- GEO5 · Diseño de muros pantalla, Estándar (factor de seguridad) --- */
  if (marco === 'geo5') {
    const G = nor.g5 || {};
    return {
      ...SIN_MINORAR, marco: 'geo5', teoria: 'asd', manual: false, situa: nor.situa, sensibles: sen,
      pas: nz(G.fs, 1.0, 'g5.fs'), glo: nz(G.glo, 1.5, 'g5.glo'), sif: nz(G.sif, 2.0, 'g5.sif'), fon: nz(G.fon, 2.0, 'g5.fon'), des,
      geo5: { pasiva: G.pasiva === 'coulomb' ? 'coulomb' : 'caquot', minimo: G.minimo !== false,
              reduc: nz(G.reduc, 0.6, 'g5.reduc'), pie: G.pie === 'apoyado' ? 'apoyado' : 'empotrado' },
      /* la nota de cálculo nombra la norma y los métodos, no el programa de referencia */
      ref: 'Teoría del factor de seguridad (equilibrio límite) · empujes según ČSN 73 0037',
    };
  }

  /* --- factor de seguridad, valores del redactor --- */
  if (marco === 'asd') return {
    ...SIN_MINORAR, marco: 'asd', teoria: 'asd', manual: false, situa: nor.situa, sensibles: sen,
    glo: nz(nor.glo, 1.5, 'glo'), sif: nz(nor.sif, 2.0, 'sif'), fon: nz(nor.fon, 2.5, 'fon'),
    pas: nz(nor.pas, 1.5, 'pas'), des,
    ref: 'Teoría del factor de seguridad · coeficientes del redactor',
  };

  /* --- estados límite, coeficientes del redactor --- */
  if (marco === 'lsd') {
    const gG = nz(nor.gG, 1.35, 'gG'), gR = nz(nor.gR, 1.40, 'gR');
    return {
      marco: 'lsd', teoria: 'lsd', manual: false, situa: nor.situa, sensibles: sen,
      gPhi: nz(nor.gPhi, 1.25, 'gPhi'), gC: nz(nor.gC, 1.25, 'gC'), gCu: nz(nor.gCu, 1.40, 'gCu'),
      gG, gQ: nz(nor.gQ, 1.50, 'gQ'), gR,
      pas: gG * gR, glo: nz(nor.glo, 1.0, 'glo'), sif: nz(nor.sif, 1.5, 'sif'), fon: nz(nor.fon, 1.0, 'fon'), des,
      ref: 'Teoría de los estados límite · coeficientes parciales del redactor',
    };
  }

  /* --- EN 1997 --- */
  if (marco === 'ec7') {
    const da = ENFOQUES_EC7[nor.da] ? nor.da : '2';
    const E = ENFOQUES_EC7[da];
    const daG = EC7_GLOBAL[nor.daGlobal] ? nor.daGlobal : '3';
    const G = EC7_GLOBAL[daG];
    return {
      marco: 'ec7', da, daGlobal: daG, teoria: 'lsd', manual: false, situa: nor.situa, sensibles: sen,
      gPhi: E.gPhi, gC: E.gC, gCu: E.gCu, gG: E.gG, gQ: E.gQ, gR: E.gR,
      pas: E.gG * E.gR,
      /* Con valores de cálculo la comprobación es acción ≤ resistencia. El
         sifonamiento se mantiene como HYD, con γG,dst/γG,stb = 1,35/0,90. */
      glo: G.gRe, sif: 1.5, fon: 1.0, des,
      /* GT-10: la global con su propio juego de coeficientes */
      global: { gPhi: G.gPhi, gC: G.gC, gCu: G.gCu, gG: G.gG, gQ: G.gQ, nombre: G.nombre },
      edicion: EC7_EDICION,
      asignacion: [
        ['Empujes, empotramiento y esfuerzos (STR/GEO)', E.nombre],
        ['Perfil de acero (STR)', 'UNE-EN 1993-5 con los esfuerzos del enfoque, γM0 = 1,00'],
        ['Estabilidad global (GEO)', G.nombre[0].toUpperCase() + G.nombre.slice(1)],
        ['Sifonamiento (HYD)', 'γG,dst = 1,35 · γG,stb = 0,90 (cociente 1,5)'],
        ['Fondo de excavación (UPL)', 'valores de cálculo, acción ≤ resistencia'],
      ],
      gM0: 1.00,
      ref: EC7_EDICION + ' · ' + E.nombre + ' · estabilidad global con el ' + G.nombre + ' · acero según UNE-EN 1993-5',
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
  /* GT-13: filtración con sus hipótesis (filtracion.js) */
  const filt = filtracion(inp, estratos, D, R.modelo && R.modelo.tipo === 'foso' ? { foso: R.modelo.foso } : {});
  const dh = filt.dh;
  const FSsif = filt.FSsif;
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
  /* GT2-16: además de cada 25 cm, el centro de cada estrato que cae en la zona; antes una
     capa blanda más fina que el paso podía quedar entre dos muestras y no verse */
  const zs = [];
  for (let z = inp.H + 0.05; z <= zTope; z += 0.25) zs.push(z);
  for (let i = 0, a = 0; i < estratos.length; a += estratos[i].e, i++) {
    const z0 = Math.max(a, inp.H), z1 = Math.min(i === estratos.length - 1 ? Infinity : a + estratos[i].e, zTope);
    if (z1 > z0) zs.push((z0 + z1) / 2);
  }
  for (const z of zs) {
    const L = estratoEn(estratos, z);
    if (L.dr !== 'coh' || !(L.cu > 0)) continue;
    const fs = 5.14 * L.cu / sv;
    if (FSlev === null || fs < FSlev) { FSlev = fs; Lfondo = L; zlev = z; }
  }
  return { dh, FSsif, FSlev, Lfondo, zlev, gmed, sv, filt };
}

/**
 * Línea de verificación del cortante (3.13.7): el mayor VEd de la ley de cálculo frente
 * a Vb,Rd, y la interacción con el momento cuando VEd > 0,5·Vb,Rd (cortante.js).
 */
function lineaCortante(nombre, E, V, MRd, escala, u, EX, detalle) {
  const C = comprobarLey(E, V.VRd, MRd, escala, V.fAlma);
  const f1 = x => x.toFixed(1).replace('.', ',');
  /* sin ley válida no hay resultado, y no se da por bueno */
  if (C.noResuelto) return { g: 'elemento', c: nombre, ok: false, noResuelto: true,
    v: 'no se ha podido evaluar: la ley de esfuerzos de cálculo no es válida', e: 'VEd ≤ Vb,Rd',
    n: 'UNE-EN 1993-5:2008, 5.2.2 · UNE-EN 1993-1-1, 6.2.6 y 6.2.8 · ' + detalle };
  const [tV, tR] = pareja(C.VEd, C.VRd, C.usoV <= TOL, 1);
  const pct = Math.round(100 * C.usoV);
  const inter = C.usoV > TOL
    ? '; el cortante supera la resistencia de la sección'
    : C.interaccion
    ? '; con VEd > 0,5·Vb,Rd el alma pierde un ' + Math.round(100 * C.interaccion.rho) + ' % (ρ) de su límite elástico y la sección queda al '
      + Math.round(100 * C.interaccion.uso) + ' % a ' + f1(C.interaccion.z).replace('.', ',') + ' m'
    : '; VEd ≤ 0,5·Vb,Rd, el momento resistente no se reduce';
  return { g: 'elemento', c: nombre,
    v: 'VEd = ' + tV + u + ' frente a Vb,Rd = ' + tR + u + ' (' + pct + ' %)' + inter,
    e: 'VEd ≤ Vb,Rd' + (C.interaccion ? '; MEd ≤ Mv,Rd (alma con (1 − ρ)·fy)' : ''), ok: C.cumple,
    n: 'UNE-EN 1993-5:2008, 5.2.2 · UNE-EN 1993-1-1, 6.2.6 y 6.2.8'
      + (V.abolla ? ' · alma esbelta: abolladura por cortante, UNE-EN 1993-1-3, 6.1.5' : '')
      + ' · VEd, el mayor cortante de la ley de cálculo, en torno a ' + f1(C.zV) + ' m · ' + detalle };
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
       cohesivo y no lo hace un granular, ni ningún suelo con agua.
       Son recomendaciones (recom): se enseñan, pero no entran en el
       veredicto. Lo decide quien proyecta, que puede entibar entre perfiles. */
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
      e: 'cohesivo en toda la altura libre', ok: granulares.length === 0, recom: true,
      n: granulares.length
        ? 'Recomendación: en suelos granulares no se recomienda el uso de ' + nPl + ' sin entibación; '
          + 'sin ella el terreno no salva el vano entre ' + nPl + ' por arqueo. Conviene tablestaca o entibar entre ' + nPl
        : 'Sin entibación el terreno salva el vano entre ' + nPl + ' por arqueo, cosa que un granular no hace' });

    const aguaEnAltura = inp.nfT < inp.H - 0.01;
    L.push({ g: 'elemento', c: 'Ausencia de agua',
      v: aguaEnAltura
        ? 'nivel freático a ' + f2(inp.nfT) + ' m, por encima del fondo (' + f2(inp.H) + ' m)'
        : 'sin agua por encima del fondo de excavación',
      e: 'nivel freático bajo el fondo', ok: !aguaEnAltura, recom: true,
      n: aguaEnAltura
        ? 'Recomendación: con agua no se recomienda el uso de ' + nPl + '; el agua arrastra el terreno por el hueco '
          + 'entre ' + nPl + '. Conviene tablestaca, o rebajar el nivel freático bajo el fondo'
        : 'El agua arrastra el terreno por el hueco entre ' + nPl + ': por eso se pide el nivel freático bajo el fondo' });

    const Madm = carril.c.W * R.sadmC / 1000;          // kN·m por elemento
    const okC = carril.M <= Madm * TOL, [tM, tMa] = pareja(carril.M, Madm, okC, 1);
    L.push({ g: 'elemento', c: 'Capacidad estructural del ' + nEl,
      v: EX.gM0 ? 'MEd = ' + tM + ' kN·m frente a Mc,Rd = ' + tMa + ' kN·m'
        : 'M = ' + tM + ' kN·m frente a ' + tMa + ' kN·m admisibles',
      e: EX.gM0 ? 'MEd ≤ Mc,Rd' : 'M ≤ M admisible', ok: okC,
      n: EX.gM0 ? 'Sección del ' + nEl + ' con W·fy/γM0, γM0 = ' + f2(EX.gM0) + ' (UNE-EN 1993-1-1), frente a los esfuerzos de cálculo del enfoque'
        : 'Sección del ' + nEl + ' con la tensión admisible fy/γM' });
    L.push(lineaCortante('Cortante del ' + nEl, carril.E,
      vRdElemento(carril.c, inp.fyC, inp.fyC / inp.gM), Madm, carril.s, ' kN', EX,
      'por elemento, a ' + f2(carril.s) + ' m · Av = ' + (carril.c.familia === 'carril' ? 'ea·(h − ep)' : 'almas·(h − 2·tf)·tw')));
    L.push({ g: 'elemento', c: 'Separación entre ' + nPl,
      v: f2(carril.s) + ' m', e: '≤ ' + f2(inp.sMaxAdm) + ' m',
      ok: carril.s <= inp.sMaxAdm + 0.005,
      n: R.verif ? (R.alargada ? 'Separación del dimensionado, con la hinca alargada por ' + motivoAlargada(R.alargada)
        : R.porEnfoque1 ? 'Separación común a las dos combinaciones del enfoque 1, la menor de las dos'
        : 'Separación dada en la verificación') : carril.s <= 0.305
        ? 'Está en el mínimo constructivo de 0,30 m: el ' + nEl + ' va al límite'
        : 'Separación deducida del momento admisible del ' + nEl });
  } else {
    const [tM, tMa] = pareja(tab.E.Mmax, tab.cap.M, tab.cumple, 1);
    L.push({ g: 'elemento', c: 'Capacidad estructural de la tablestaca',
      v: EX.gM0 ? 'MEd = ' + tM + ' kN·m/m frente a Mc,Rd = ' + tMa + ' kN·m/m'
        : 'M = ' + tM + ' kN·m/m frente a ' + tMa + ' kN·m/m admisibles',
      e: EX.gM0 ? 'MEd ≤ Mc,Rd' : 'M ≤ M admisible', ok: tab.cumple,
      n: (tab.cap.catalogo
        ? (tab.cap.reescalado
          ? 'Momento de catálogo (' + f1(tab.cap.Mcat) + ' kN·m/m con γM ' + f2(tab.cap.gMcat) + ') llevado a γM ' + f2(inp.gM) + ' · UNE-EN 1993-5'
          : 'Momento admisible de catálogo · UNE-EN 1993-5')
        : 'Código Estructural (RD 470/2021) · UNE-EN 1993-5')
        + (EX.gM0 ? ' · Mc,Rd = W·fy/γM0 con γM0 = ' + f2(EX.gM0) + ', frente a los esfuerzos de cálculo del enfoque' : '') });
    if (tab.perfil) {
      const VT = vRdTablestaca(tab.perfil, inp.fyT, inp.fyT / inp.gM);
      L.push(lineaCortante('Cortante de la tablestaca', tab.E, VT, tab.cap.M, 1, ' kN/m', EX,
        'Av = ' + (VT.nAlmas > 1 ? VT.nAlmas + '·' : '') + 'tw·(h − tf)·1000/b (' + (VT.nAlmas > 1 ? 'dos almas por pila, perfil en U' : 'un alma por pila') + ') con tw = ' + f1(VT.tw) + ' mm y tf = ' + f1(VT.tf) + ' mm'
        + (VT.estimado ? ' ESTIMADOS (el catálogo no da los espesores: conviene la ficha del fabricante)' : '')));
    }
  }

  /* ---------- lo que afecta al conjunto tablestaca/carril + terreno ---------- */
  /* Bajo estados límite no procede hablar de factor de seguridad sobre el
     pasivo: lo que hay es una resistencia minorada y unas acciones mayoradas. */
  if (R.verif && (R.alargada || R.porEnfoque1)) {
    const V = R.verif;
    const porQue = R.alargada ? 'alargada por ' + motivoAlargada(R.alargada)
      : V.Dv > R.porEnfoque1.Dpropia + 0.005 ? 'alargada para cumplir también la combinación ' + R.porEnfoque1.otra
        : 'común a las dos combinaciones';
    L.push({ g: 'sistema', c: 'Equilibrio de la pantalla (rotación o traslación)',
      v: 'D = ' + f2(V.Dv) + ' m, ' + porQue + '; el equilibrio pide ' + f2(V.Dnec) + ' m'
        + (V.FSalc != null ? (EX.teoria === 'lsd' ? ' · equilibrio con el pasivo dividido hasta ' + f2(V.FSalc)
          : ' · FS alcanzado sobre el pasivo ' + f2(V.FSalc)) : ''),
      e: 'D ≥ D necesaria', ok: V.equilibrio && V.Dv >= V.Dnec - 0.005,
      n: (R.alargada ? mayus(motivoAlargada(R.alargada)) + (R.alargada.por.length > 1 ? ' piden' : ' pide') + ' más hinca que el equilibrio de la pantalla'
        : 'El enfoque 1 exige que la misma pantalla cumpla las dos combinaciones') + '; la necesaria incluye el sobreempotramiento ('
        + (inp.apoyos.length ? '10 %' : '20 %, Blum') + ') y el mínimo constructivo de ' + f2(V.Dmin) + ' m' });
  } else if (R.verif) {
    const V = R.verif;
    L.push({ g: 'sistema', c: 'Hinca dada frente a la necesaria',
      v: 'D = ' + f2(V.Dv) + ' m frente a ' + (isFinite(V.Dnec) ? f2(V.Dnec) + ' m necesarios' : 'ninguna que equilibre')
        + (V.FSalc != null ? (EX.teoria === 'lsd' ? ' · equilibrio con el pasivo dividido hasta ' + f2(V.FSalc)
          : ' · FS alcanzado sobre el pasivo ' + f2(V.FSalc)) : ''),
      e: 'D ≥ D necesaria', ok: V.equilibrio && V.Dv >= V.Dnec - 0.005,
      n: 'Verificación de la longitud dada (L = ' + f2(inp.H + V.Dv) + ' m): la necesaria incluye el sobreempotramiento ('
        + (inp.apoyos.length ? '10 %' : '20 %, Blum') + ') y el mínimo constructivo de ' + f2(V.Dmin) + ' m' });
  }
  /* en la verificación, el equilibrio es el de la hinca dada, ya comprobado arriba */
  const G5 = EX.geo5 && tab.geo5;
  if (!R.verif && G5) {
    const g = tab.geo5;
    L.push({ g: 'sistema', c: 'Equilibrio de la pantalla (rotación o traslación)',
      v: g.metodo === 'voladizo'
        ? 'Mres/Mvol = ' + f2(inp.FS) + ' respecto del punto de giro a ' + f2(g.zGiro) + ' m; el pie se alarga '
          + f2(g.dx) + ' m hasta equilibrar los cortantes'
        : (g.metodo === 'apoyado' ? 'soporte libre: ' : 'viga equivalente: ') + 'punto de carga nula a ' + f2(g.u)
          + ' m bajo el fondo, x = ' + f2(g.x) + ' m' + (g.metodo === 'apoyado' ? '' : ' y Δx = ' + f2(g.dx) + ' m')
          /* con un apoyo en el fondo y la pantalla en voladizo por encima, el pie no queda libre */
          + (g.metodo === 'apoyado' && Math.abs(g.R || 0) > 0.5
            ? '; el pie no llega a quedar libre: se articula 0,10 m por debajo, con una reacción de ' + f2(Math.abs(g.R)) + ' kN/m'
            : ''),
      e: g.metodo === 'voladizo' ? 'FS = ' + f2(EX.pas) : 'M = 0 y T = 0 en el pie', ok: true, n: EX.ref });
  }
  if (!R.verif && !G5) L.push({ g: 'sistema', c: 'Equilibrio de la pantalla (rotación o traslación)',
    v: EX.teoria === 'lsd'
      ? 'D = ' + f2(R.D != null ? R.D : tab.D) + ' m con el pasivo dividido por '
        + f2(inp.FS) + ' (γG·γR)'
      : 'FS = ' + f2(inp.FS) + ' sobre el empuje pasivo',
    e: EX.teoria === 'lsd' ? 'existe equilibrio con los valores de cálculo' : '≥ ' + f2(inp.voladizoExtraordinario ? inp.FS : EX.pas),
    ok: inp.FS >= EX.pas - 0.005,
    n: inp.voladizoExtraordinario   // V09
      ? EX.ref + '. En voladizo la tabla 2.1 no da coeficiente para el equilibrio límite en situación extraordinaria: se toma, como criterio adoptado y no como prescripción de la tabla, el de la situación persistente, 1/0,6 = ' + f2(inp.FS) + '; su aplicabilidad la justifica el técnico responsable'
      : EX.ref });
  const fsLinea = (FS, ex) => { const [a, b] = minimo(FS, ex); return { v: 'FS = ' + a, e: '≥ ' + b, ok: FS >= ex }; };
  /* GT-06: un pésimo con círculos sin converger por debajo no se da por bueno */
  /* GT-14: el dominio de búsqueda se escribe; un pésimo en el borde tras ampliar no se da por bueno */
  const domTxt = glob && glob.dominio ? ' · Búsqueda: centros x ' + f2(glob.dominio.xMin) + ' a ' + f2(glob.dominio.xMax)
    + ' m, alturas ' + f2(glob.dominio.yMin) + ' a ' + f2(glob.dominio.yMax) + ' m, radio ' + glob.dominio.radio
    + (glob.ampliaciones ? ' (dominio ampliado ' + glob.ampliaciones + (glob.ampliaciones > 1 ? ' veces' : ' vez') + ' porque el pésimo caía en el borde)' : '')
    + '. ' + glob.hipotesis : '';
  if (glob && glob.enBorde) L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    v: 'No fiable: el pésimo (FS ' + f2(glob.crit.FS) + ') sigue en el borde del dominio ampliado', e: '≥ ' + f2(EX.glo), ok: false, noResuelto: true,
    n: 'GT-14: el mínimo puede estar fuera de la zona explorada' + domTxt });
  else if (glob && glob.fiable === false) L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    v: 'No fiable: ' + glob.noConv + ' círculos sin converger, alguno con FS estimado ' + f2(glob.minNoConv)
      + ' por debajo del pésimo convergido (' + f2(glob.crit.FS) + ')', e: '≥ ' + f2(EX.glo), ok: false, noResuelto: true,
    n: 'La iteración de Bishop no ha convergido en todos los círculos: el pésimo no está garantizado' });
  /* GT-26: fuera de [0,05, 25] la iteración no converge a un FS: se escribe la cota */
  else if (glob && glob.crit.acotado === 'colapso') L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    v: 'FS < 0,05 (el círculo pésimo desliza)', e: '≥ ' + f2(EX.glo), ok: false, n: EX.ref });
  else if (glob && glob.crit.acotado === 'alto') L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    v: 'FS > 25 (todos los círculos, muy estables)', e: '≥ ' + f2(EX.glo), ok: EX.glo <= 25, n: EX.ref });
  else if (glob) L.push({ g: 'sistema', c: 'Estabilidad global del conjunto',
    ...fsLinea(glob.crit.FS, EX.glo), residuo: glob.crit.residuo, n: EX.ref + domTxt });
  /* GT-05: sin ningún círculo válido la global no está resuelta, y eso no es cumplir */
  else L.push({ g: 'sistema', c: 'Estabilidad global del conjunto', v: 'No resuelta: ningún círculo válido y convergido',
    e: '≥ ' + f2(EX.glo), ok: false, noResuelto: true,
    n: 'Bishop no ha encontrado ningún círculo válido y convergido que pase por debajo de la punta: la estabilidad global queda sin '
      + 'verificar y no se puede dar por buena' });
  /* sin tenerlo en cuenta, el FS se sigue escribiendo para que se pueda revisar,
     pero no cuenta en el veredicto ni alarga la hinca */
  const fl = C.filt || {};
  const hip = fl.hipotesis && fl.hipotesis.length ? ' · ' + fl.metodo + ': ' + fl.hipotesis.join('; ') : '';
  if (fl.alcance === false && inp.conSif) L.push({ g: 'sistema', c: 'Sifonamiento en el fondo', ok: false, noResuelto: true,
    v: 'Fuera del alcance del modelo', e: '≥ ' + f2(EX.sif), n: 'GT-13: ' + fl.motivo });
  else if (C.FSsif !== null && !inp.conSif) L.push({ g: 'sistema', c: 'Sifonamiento en el fondo',
    ...fsLinea(C.FSsif, EX.sif), off: true,
    n: 'No se tiene en cuenta por decisión del redactor (paso Agua): no cuenta en el veredicto ni alarga la hinca' });
  else if (C.FSsif !== null) L.push({ g: 'sistema', c: 'Sifonamiento en el fondo',
    /* V12 (Auditoría VI, criterio del usuario): se mantiene el prisma o el recorrido 1D, que
       son promedios; el alcance se declara */
    /* VII (reserva V12): el alcance se declara con cualquier contraste de permeabilidad, no solo por encima de 10 */
    ...fsLinea(C.FSsif, EX.sif), n: EX.ref + hip + (!(fl.contraste > 1 + 1e-9) ? '' : `. Es un gradiente medio en el prisma (contraste de permeabilidad ${fl.contraste.toFixed(1).replace(".", ",")}): no certifica el gradiente local en una capa de salida poco permeable, que pide una red de flujo; esa conclusión queda pendiente de un cálculo hidráulico aparte`) });
  else if (fl.alcance !== false) L.push({ g: 'sistema', c: 'Sifonamiento en el fondo',
    v: inp.sinAgua ? 'No procede (sin nivel freático)' : 'No procede (sin desnivel de agua)', e: '—', ok: true,
    n: inp.sinAgua ? 'El agua no se considera en el cálculo (paso Agua)' : 'CTE DB SE-C, 6.3.2.2' });
  /* GT-13: subpresión bajo una capa poco permeable del fondo */
  if (fl.upl && !inp.sinAgua) L.push({ g: 'sistema', c: 'Subpresión en el fondo (levantamiento)',
    ...fsLinea(fl.upl.FS, FS_UPL),
    n: 'Peso de las capas hasta ' + f2(fl.upl.z) + ' m (' + f1(fl.upl.G) + ' kPa) frente a la presión del agua bajo '
      + fl.upl.capa + ' (' + f1(fl.upl.U) + ' kPa), sin pérdida de carga: 0,9·G ≥ U (CTE DB SE-C 7.4.3)' });
  if (C.FSlev !== null) L.push({ g: 'sistema', c: 'Estabilidad del fondo de excavación',
    ...fsLinea(C.FSlev, EX.fon), n: EX.ref });
  /* Equilibrio vertical: la componente descendente del rozamiento del trasdós más el peso
     propio deben ser absorbidos por el fuste y la punta (CTE DB SE-C 6.3). */
  if (R.vert) L.push({ g: 'sistema', c: 'Equilibrio vertical de la pantalla',
    v: 'V = ' + arriba(R.vert.V, 1) + ' kN/m frente a ' + f0e(R.vert.Rd) + ' kN/m disponibles · FS = ' + abajo(Math.min(R.vert.FS, 99)),
    e: 'FS ≥ 2,0', ok: R.vert.FS >= 2.0, info: true,
    n: 'Resistencia estimada a partir del N SPT; comprobar con el estudio geotécnico'
     + (R.vert.Vanc ? '. Incluye ' + f1(R.vert.Vanc) + ' kN/m de componente vertical de los '
        + 'tirantes' : '') });
  if (R.kranz) {
    R.kranz.niveles.forEach(k => {
      const [tF, tE] = minimo(k.FS, R.kranz.exigido, k.cumple);
      L.push({ g: 'sistema', c: 'Conjunto anclado · bloque de Kranz hasta el tirante ' + k.nivel,
        v: 'FS = ' + tF + ' · esfuerzo posible ' + abajo(k.Apos, 1) + ' frente a '
         + arriba(k.A, 1) + ' kN/m',
        e: '≥ ' + tE, ok: k.cumple,
        n: 'Macizo entre la pantalla, el centro del bulbo y la punta; DIN 4125' });
    });
  }
  if (R.atado && R.atado.usar) {
    /* GT2-23: cada nivel con su número real; uno sin viga dimensionada sale como «No cumple» */
    R.atado.niveles.forEach((x, i) => {
      if (x.nula) {
        L.push({ g: 'elemento', c: 'Viga de atado del nivel ' + (i + 1), ok: false,
          v: 'no se ha podido dimensionar (' + (x.motivo || 'sin solución') + ')', e: 'σ ≤ fy/γM',
          n: 'Nivel a z = ' + f2(x.z) + ' m. Sin viga de atado el apoyo repartido del modelo no existe' });
        return;
      }
      const [tS, tSa] = pareja(x.sig, x.sadm, x.cumple, 1);
      const cv = x.cortante;                                   // M2-21: solo en la variante de pruebas
      L.push({ g: 'elemento', c: 'Viga de atado del nivel ' + (i + 1),
        v: x.viga.nom + (x.pareja ? ' (hueco ' + x.hueco + ' mm)' : '') + ' · σ = ' + tS + ' frente a ' + tSa + ' MPa'
          + (cv ? ' · VEd = ' + f1(cv.VEd) + ' frente a Vb,Rd = ' + f1(cv.VRd) + ' kN'
            + (cv.usoMV > 0 ? ' · flexión con el alma reducida ' + f2(cv.usoMV) : '') : ''),
        e: cv ? 'σ ≤ fy/γM · VEd ≤ Vb,Rd' : 'σ ≤ fy/γM (cortante no comprobado)', ok: x.cumple,
        /* VIII-02: el esquema real; VIII-03: en producción se dice que el cortante no se comprueba */
        n: (x.esquema
          ? 'Viga continua de ' + f2(x.esquema.L) + ' m sobre ' + x.esquema.n + ' apoyos cada ' + f2(x.s) + ' m con vuelos de ' + f2(x.esquema.a)
            + ' m, en envolvente con el tramo interior (q·s²/10 y 0,6·q·s): M = ' + f1(x.M) + ' kN·m (' + x.esquema.gobierna + '), V = ' + f1(x.V) + ' kN (' + x.esquema.enV + ')'
          : 'Tramo interior de viga continua, sin longitud de muro: M = q·s²/10 = ' + f1(x.M) + ' kN·m; no vale para los extremos, que hay que comprobar aparte')
         + ', flectando en horizontal sobre el eje fuerte'
         + (cv ? '' : '. El cortante de la viga no se comprueba: la viga queda comprobada solo a flexión')
         + (x.pareja ? '; dos perfiles iguales con el tendón entre ellos: doble módulo resistente y dos almas' : '')
         + (cv ? '; cortante ' + f1(x.Vapoyo) + ' kN con la interacción con la flexión (UNE-EN 1993-1-1, 6.2.6 y 6.2.8)' : '') });
    });
  } else if (R.atado && !R.atado.usar) {
    L.push({ g: 'elemento', c: 'Viga de atado', v: 'no se dispone', e: '—', ok: true,
      info: true, n: 'El apoyo repartido del modelo la da por supuesta: sin ella hay que '
       + 'comprobar aparte la flexión horizontal del paramento entre apoyos' });
  }
  if (R.codales && R.codales.niveles.length) {
    /* GT2-22: cada nivel con su número real; uno sin codal posible sale como «No cumple» */
    R.codales.niveles.forEach((x, i) => {
      if (x.nula) {
        L.push({ g: 'elemento', c: 'Pandeo del codal del nivel ' + (i + 1), ok: false,
          v: 'ningún perfil del catálogo cruza ' + f2(x.luz || 0) + ' m con N = ' + f1(x.Rh) + ' kN/m',
          e: 'N ≤ Nb,Rd·(1 − Mpp/MRd)',
          n: 'Nivel a z = ' + f2(x.z) + ' m: hay que apear el codal a media luz, ir a celosía o cambiar de sistema' });
        return;
      }
      const okP = x.cumplePandeo !== undefined ? x.cumplePandeo : x.cumple;
      const [tN, tNr] = pareja(x.N, x.NbRdEf, okP, 1);
      L.push({ g: 'elemento', c: 'Pandeo del codal del nivel ' + (i + 1),
        /* GT2-21: si el peso propio ya agota la flexión, se dice así (no «0 frente a 0») */
        v: x.perfil.nom + ' cada ' + f2(x.sep) + ' m · ' + (x.usoM >= 1
          ? 'el peso propio solo ya agota la flexión: Mpp/MRd = ' + f2(x.usoM)
          : 'N = ' + tN + ' kN frente a ' + tNr + ' kN'),
        e: 'N ≤ Nb,Rd·(1 − Mpp/MRd)', ok: okP,
        n: 'Eje débil con la luz libre de ' + f2(x.luz) + ' m, curva c de EN 1993-1-1, '
         + 'más la flexión del peso propio'
         /* IX-01: el axil del codal más cargado de la viga de atado continua */
         + (x.fApoyo > 1 + 1e-9 ? '. N es la reacción del apoyo más cargado de la viga de atado, ' + f2(x.fApoyo)
           + ' veces R·s = ' + f1(x.Nmed) + ' kN' : '') });
      /* GT2-24 */
      if (x.sepExcede) L.push({ g: 'elemento', c: 'Separación de los codales del nivel ' + (i + 1), ok: false,
        v: f2(x.sep) + ' m impuesta', e: '≤ ' + f2(x.sepMax) + ' m (máxima admitida)',
        n: 'La separación impuesta se verifica tal cual; reducirla es decisión del redactor' });
    });
  }
  if (R.tirantes) {
    R.tirantes.lista.forEach((t, i) => {
      /* El bulbo se dimensiona para el esfuerzo, así que N y Ra,d salen iguales: si no
         cumple es por otra cosa, y la línea tiene que decir cuál. */
      const motivo = [];
      if (t.Rd * TOL < t.Pd) motivo.push('el bulbo no da el esfuerzo');
      if (t.RdTendon * TOL < t.Pd) motivo.push('el tendón no da el esfuerzo');
      if (t.RdAdh * TOL < t.Pd) motivo.push('la adherencia tendón-lechada no da el esfuerzo');
      if (t.Lb > 10.001) {
        const sMax = Math.floor(t.sh * 10 / t.Lb * 20) / 20;
        motivo.push('bulbo de ' + f1(t.Lb) + ' m, más de los 10 m que se movilizan enteros'
          + (sMax >= 1 ? ': con los tirantes cada ' + f2(sMax) + ' m o menos bajaría de 10 m' : ': hay que buscar un estrato mejor o añadir un nivel'));
      }
      if (t.flojos && t.flojos.length) motivo.push('bulbo en terreno flojo (' + t.flojos.join(', ')
        + '): hay que llevarlo a un estrato competente, inclinándolo más o bajando el tirante');
      L.push({ g: 'sistema', c: 'Arrancamiento del tirante ' + (i + 1) + ' · z ' + f2(t.z) + ' m',
        v: 'PN = ' + f1(t.PN) + ' kN · Pd = ' + f2(t.F).replace(/0$/, '') + '·PN = ' + f1(t.Pd) + ' kN frente a ' + f1(t.Rd) + ' kN de bulbo, '
          + f1(t.RdTendon) + ' kN de tendón y ' + f1(t.RdAdh) + ' kN de adherencia'
          + (!t.cumple && motivo.length ? ' · ' + motivo.join(' · ') : ''),
        e: 'Pd ≤ Ra,d, tendón y adherencia · bulbo ≤ 10 m en terreno competente', ok: t.cumple,
        n: (t.fApoyo > 1 + 1e-9 ? 'PN es la reacción del apoyo más cargado de la viga de atado (' + f2(t.fApoyo)
           + ' veces la repartida, ' + f1(t.PNmed) + ' kN; ésta es la que entra en el equilibrio y en el bloque de Kranz). ' : '')
         + 'Anclaje ' + t.situacion + ' (F = ' + f2(t.F) + ', FR = ' + f2(t.FR) + '). Bulbo de ' + f1(t.Lb) + ' m con τ = ' + f0e(t.tau) + ' kPa, '
         + (t.tauOrigen === 'manual' ? 'dato del proyecto' : t.tauOrigen === 'bulbo' ? 'adherencia admisible de la Guía de anclajes de la DGC (τ = a_adm·F3)'
           : t.tauOrigen === 'mixto' ? 'en parte de la Guía de anclajes de la DGC y en parte presuntivo del terreno' : 'valor presuntivo estimado del terreno')       // VI03
         + ': la longitud definitiva se confirma con los ensayos de UNE-EN 1537' });
    });
  }
  if (desp) {
    const rel = 100 * Math.abs(desp.vHead) / 1000 / inp.H;
    const [tRel, tDes] = pareja(rel, EX.des);
    L.push({ g: 'sistema', c: 'Desplazamiento en cabeza',
      v: (desp.vHead < 0 ? '-' : '') + arriba(Math.abs(desp.vHead), 1) + ' mm (' + tRel + ' % de H)',
      e: '≤ ' + tDes + ' % de H', ok: rel <= EX.des, els: true,
      n: 'Aptitud al servicio. El DB SE-C (2.4.3.1) no fija un límite general: debe establecerse en proyecto' });
  }

  /* GT-08: los modelos de Winkler de los que salen los esfuerzos y los movimientos tienen que
     haber convergido. En el de cálculo, con el pasivo minorado, que plastifique es el estado
     límite buscado. */
  {
    /* R29 (decisión del redactor, 2026-12-10): el estado de servicio no limita la valoración
       final. La convergencia de los modelos de cálculo (esfuerzos) sigue siendo una comprobación;
       la de los de servicio se informa aparte, como línea de servicio, sin contar en el dictamen. */
    const conv = (c, ws, n, els) => {
      ws = ws.filter(([, w]) => w && typeof w.conv === 'boolean');
      if (!ws.length) return;
      const sin = ws.filter(([, w]) => !w.conv);
      L.push({ g: 'sistema', c, ok: !sin.length, ...(els ? { els: true } : {}),
        v: sin.length ? 'Sin converger: ' + sin.map(([k, w]) => k + ' (' + w.its + ' iteraciones)').join(', ')
                      : 'Convergido (' + Math.max(...ws.map(([, w]) => w.its)) + ' iteraciones como máximo)',
        e: 'convergido', residuo: Math.max(...ws.map(([, w]) => Number.isFinite(w.residuo) ? w.residuo : 0)),   // GT-20
        n });
    };
    conv('Modelo de Winkler (convergencia)', [['esfuerzos', tab && tab.E], ['esfuerzos del ' + nEl, carril && carril.E]],
      'Si la iteración del terreno elastoplástico no converge, los esfuerzos no son resultado', false);
    conv('Modelo de Winkler de servicio (convergencia)', [['servicio', R.desp], ['servicio del ' + nEl, R.despC]],
      'Solo informativo: el estado de servicio no limita la valoración final. Si no converge, los movimientos son orientativos', true);
    /* R26 (decisión del redactor, 2026-12-10): se retira la comprobación de representatividad del
       modelo en servicio que añadió R7; la memoria sigue informando de la plastificación */
  }

  /* GT2-45 y GT2-07: la solución, en todas las situaciones; si alguna no tiene solución o
     no pasa, el dictamen no es favorable */
  if (Array.isArray(R.fases) && (R.fases.length > 1 || R.fases.some(f => !f.ok))) {
    const nom = { CP: 'CP (corto plazo)', LP: 'LP (largo plazo)' };
    const f1d = x => (Number.isFinite(x) ? x.toFixed(1).replace('.', ',') : '—');
    L.push({ g: 'sistema', c: 'Situaciones de corto y largo plazo', ok: R.fases.every(f => f.ok),
      v: R.fases.map(f => (nom[f.fase] || f.fase) + ': ' + (f.ok ? 'cumple' : 'NO CUMPLE, ' + f.motivo)
        + (f.M != null ? ' (M ' + f1d(f.M) + ' de ' + f1d(f.MRd) + ' · V ' + f1d(f.V) + ' de ' + f1d(f.VRd) + ')' : '')).join(' · '),
      e: 'la solución adoptada cumple en todas',
      n: 'La pantalla tiene que resistir en todas las situaciones: en suelos cohesivos, a corto plazo (sin drenaje, con cu) '
        + 'y a largo plazo (drenado). Se comprueban con la hinca, el perfil y la separación adoptados; una situación sin '
        + 'equilibrio no se puede dar por buena' });
  }

  const ult = L.filter(x => !x.els && !x.info && !x.off && !x.recom);
  const deGrupo = g => ult.filter(x => x.g === g);
  return {
    R: L, C,
    todo: ult.every(x => x.ok),
    serv: L.filter(x => x.els).every(x => x.ok),
    info: L.filter(x => x.info).every(x => x.ok),
    recomendaciones: L.filter(x => x.recom && !x.ok).map(x => x.n),
    okElemento: deGrupo('elemento').every(x => x.ok),
    okSistema:  deGrupo('sistema').every(x => x.ok),
    EX,
  };
}

/* ============================================================
   9 · Orquestador: del modelo al resultado completo
   ============================================================ */
export function calcular(modelo, opciones = {}) {
  const R = calcularSinMedir(modelo, opciones);
  /* piezas y acero reales de la pantalla corrida (el foso la rehace con su perímetro) */
  if (R && R.gob) R.medicion = medicion(R, { cerrado: false, Lm: +R.inp.Lm });
  return R;
}

function calcularSinMedir(modelo, opciones = {}) {
  const nor = modelo.normativa || {};
  /* El enfoque 1 obliga a comprobar las dos combinaciones: se calculan
     ambas y se presenta la que gobierna, exigiendo que cumplan las dos. */
  if (nor.marco === 'ec7' && (nor.da || '2') === '1' && !opciones.unaSola) {
    const mc = da => ({ ...modelo, normativa: { ...nor, da } });
    const c1 = calcular(mc('1-1'), { unaSola: true });
    const c2 = calcular(mc('1-2'), { unaSola: true });
    const [d1, d2] = igualarEnfoque1(modelo, mc, c1, c2, opciones);
    return envolventeEnfoque1(d1, d2, [c1, c2]);
  }
  return alargarHinca(modelo, calcularUna(modelo, opciones), opciones);
}

/* ------------------------------------------------------------
   La hinca del equilibrio es la mínima para que la pantalla no gire,
   pero hay dos comprobaciones del conjunto que también dependen de ella:
   - la estabilidad global: el círculo de deslizamiento pasa por debajo
     de la punta, y con más apoyos la hinca se acorta y el FS empeora;
   - el sifonamiento: el agua rodea la punta, y con poca hinca el camino
     es corto y el fondo de la excavación se levanta.
   Si alguna no llega a lo exigido, se alarga la hinca hasta que lleguen
   las dos y se recalcula todo con esa longitud, como en una verificación.
   Al verificar una longitud dada nunca se alarga.
   ------------------------------------------------------------ */
const NOMBRE_ALARGA = { global: 'la estabilidad global', sifonamiento: 'el sifonamiento' };
const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);

/** La menor hinca desde la del equilibrio, redondeada para que la longitud vaya de 5 en 5 cm,
    con la que llega(D) se cumple; null si ni en el tope llega. */
export function hincaHasta(R, llega) {
  const P = R.gob.P, H = R.inp.H;
  const tope = Math.min(R.inp.Dmax, (P.n - 1) * DZ - H - 0.05);
  if (!(tope > R.D)) return null;
  /* se sube desde la hinca del equilibrio (+0,25, +0,5, +1, +2 m…) hasta la primera que
     llega, y se afina por bisección entre esa y la anterior */
  let lo = R.D, hi = null;
  for (let paso = 0.25; ; paso *= 2) {
    const D = Math.min(R.D + paso, tope);
    if (llega(D)) { hi = D; break; }
    lo = D;
    if (D >= tope - 1e-9) return null;
  }
  for (let k = 0; k < 16 && hi - lo > 0.01; k++) { const md = (lo + hi) / 2; llega(md) ? hi = md : lo = md; }
  let D = Math.ceil((H + hi) * 20 - 1e-9) / 20 - H;
  /* las curvas FS(D) no son del todo monótonas: si con el redondeo aún no llega, se sube de 5 en 5 cm */
  for (let k = 0; k < 20 && D <= tope + 1e-9 && !llega(D); k++) D += 0.05;
  /* GT2-18: nunca por encima del tope ni una hinca que no llega; si el redondeo no sirve,
     la de la bisección, que sí llega y está dentro */
  if (D > tope + 1e-9 || !llega(D)) D = hi;
  return D;
}

/* Bishop descarta los círculos con FS por encima de 25: si con más hinca ya no queda
   ninguno, es que todos están muy por encima de lo exigido, no que no llegue */
/* GT-05: sin círculo no hay verificación, así que no llega (antes se daba por buena) */
/* GT-10: la estabilidad global con el terreno, la sobrecarga y el FS de su propio enfoque (EC7) */
export function globalDe(R, D, o) {
  /* GT2-14: en todas las situaciones (CP y LP), no solo en la de referencia; manda la de
     menor FS, y una sin resultado o no fiable no se pierde. */
  const fases = (R.A && R.A.length ? R.A : [R.gob]).map(a => a.fase);
  const G = R.EX.global;
  const una = fase => {
    if (!G) return estabilidadGlobal(R.inp, R.estratos, (R.A || []).find(a => a.fase === fase)?.P || R.gob.P, D, o);
    R._global = R._global || {};
    if (!R._global[fase]) {
      const est = estratosDeCalculo(R.estratosCar, G);
      const inpG = { ...R.inp, q: (+R.modelo.cargas.q || 0) * G.gQ, gT: est.length ? +est[0].g || 0 : 0 };
      R._global[fase] = { inp: inpG, estratos: est, P: perfilEmpujes(inpG, est, fase) };
    }
    const x = R._global[fase];
    return estabilidadGlobal(x.inp, x.estratos, x.P, D, o);
  };
  const porFase = fases.map(f => ({ fase: f, g: una(f) }));
  if (porFase.length === 1) { const g = porFase[0].g; if (g) g.porFase = porFase; return g; }
  /* sin círculo en una situación: no hay verificación (GT-05), manda esa */
  const sin = porFase.find(x => !x.g);
  if (sin) return null;
  const peor = porFase.reduce((a, b) => (b.g.crit.FS < a.g.crit.FS ? b : a));
  return { ...peor.g, fase: peor.fase, porFase, fiable: porFase.every(x => x.g.fiable !== false) && peor.g.fiable !== false };
}
const globalLlega = R => D => { const g = globalDe(R, D); return !!g && g.fiable !== false && g.crit.FS >= R.EX.glo; };   /* GT-06: y fiable */
const sifonLlega = R => D => { const C = chequeos({ ...R, D }); if (C.filt && C.filt.alcance === false) return false; const s = C.FSsif; return s === null || s >= R.EX.sif; };

/** La menor hinca, redondeada a 5 cm por arriba, con la que la estabilidad global llega a lo exigido. */
export function hincaPorGlobal(R) { return hincaHasta(R, globalLlega(R)); }

/** La menor hinca, redondeada a 5 cm por arriba, con la que el sifonamiento llega a lo exigido. */
export function hincaPorSifonamiento(R) { return hincaHasta(R, sifonLlega(R)); }

/** Lo que ha alargado la hinca, en palabras: «la estabilidad global», «el sifonamiento» o los dos. */
export function motivoAlargada(A, sinArticulo = false) {
  const t = A.por.map(p => NOMBRE_ALARGA[p]).join(' y ');
  return sinArticulo ? t.replace(/(^|y )(la|el) /g, '$1') : t;
}

/** La frase que explica el alargamiento, la misma en el panel y en la nota de cálculo. */
export function explicaAlargada(A, EX) {
  const f2 = x => x.toFixed(2).replace('.', ',');
  const fs = [];
  if (A.FSeq != null) fs.push('el FS global era ' + abajo(A.FSeq) + ' (exigido ' + f2(EX.glo) + ')');
  if (A.FSsifEq != null) fs.push('el FS frente al sifonamiento era ' + abajo(A.FSsifEq) + ' (exigido ' + f2(EX.sif) + ')');
  return 'La hinca la gobierna ' + NOMBRE_ALARGA[A.gobierna] + ': con la del equilibrio de la pantalla, D = '
    + f2(A.Deq) + ' m, ' + fs.join(' y ') + '. Se ha alargado a D = ' + f2(A.D) + ' m, longitud '
    + f2(A.L) + ' m, y todo el cálculo se ha rehecho con ella.';
}

function alargarHinca(m, R, opciones) {
  if (R.modoVerif || !R.gob) return R;
  const f2 = x => x.toFixed(2).replace('.', ',');
  const C = chequeos(R);
  const fallaGlo = !!R.glob && R.glob.crit.FS < R.EX.glo - 1e-9;
  const fallaSif = R.inp.conSif && C.FSsif !== null && C.FSsif < R.EX.sif - 1e-9;
  if (!fallaGlo && !fallaSif) return R;
  const Dglo = fallaGlo ? hincaPorGlobal(R) : null;
  const Dsif = fallaSif ? hincaPorSifonamiento(R) : null;
  if (fallaGlo && Dglo == null) R.avisos.push('La estabilidad global no llega a lo exigido ni alargando la '
    + 'pantalla hasta ' + f2(R.inp.Dmax) + ' m de hinca: hay que cambiar el planteamiento (menos excavación, '
    + 'rebajar el agua o mejorar el terreno).');
  if (fallaSif && Dsif == null) R.avisos.push('El sifonamiento no llega a lo exigido ni alargando la pantalla '
    + 'hasta ' + f2(R.inp.Dmax) + ' m de hinca: el desnivel de agua es demasiado grande para resolverlo con hinca. '
    + 'Hay que rebajar el agua del trasdós (pozos o agotamiento), empotrar la pantalla en un estrato impermeable '
    + 'o lastrar el fondo.');
  if (Dglo == null && Dsif == null) return R;
  /* la mayor de las dos y, con ella, que llegue también la otra (las curvas no son del todo
     monótonas); la que no tiene arreglo no se exige */
  let D = Math.max(Dglo ?? -1, Dsif ?? -1);
  const gloOk = globalLlega(R), sifOk = sifonLlega(R);
  const vale = d => (Dglo == null && fallaGlo ? true : !R.glob || gloOk(d)) && (Dsif == null && fallaSif ? true : sifOk(d));
  /* GT2-18: sin pasar del tope; si no se encuentra una que valga para las dos, se queda la
     mayor de las dos (cada una llega a la suya) y el dictamen de la alargada dirá cuál falta */
  const D1 = D, topeAl = Math.min(R.inp.Dmax, (R.gob.P.n - 1) * DZ - R.inp.H - 0.05);
  for (let k = 0; k < 20 && !vale(D) && D + 0.05 <= topeAl + 1e-9; k++) D += 0.05;
  if (!vale(D)) D = D1;
  const L = Math.round((R.inp.H + D) * 100) / 100;
  const sep = R.mejorCarril ? Math.max(0.30, Math.floor(R.mejorCarril.s * 20 + 1e-9) / 20) : null;
  const por = [];
  if (Dglo != null) por.push('global');
  if (Dsif != null) por.push('sifonamiento');
  const motivo = { por, gobierna: (Dsif ?? -1) > (Dglo ?? -1) ? 'sifonamiento' : 'global' };
  const R2 = calcularUna({ ...m, verif: { activa: true, L, s: sep } }, { ...opciones, alargada: motivo });
  if (!R2.gob) return R;
  R2.modelo = m;
  R2.avisos.push(...R.avisos.filter(a => /^(La estabilidad global|El sifonamiento) no llega/.test(a)));
  /* el panel y la nota lo explican con R.alargada; no hace falta repetirlo en los avisos */
  R2.alargada = { ...motivo, Deq: R.D, D: R2.D, L,
    FSeq: fallaGlo ? R.glob.crit.FS : null, FSsifEq: fallaSif ? C.FSsif : null };
  return R2;
}


function calcularUna(m, opciones = {}) {
  const inp = {
    H: +m.geom.H, Lm: +m.geom.Lm, q: +m.cargas.q,
    /* «Sin nivel freático» (paso Agua): el agua queda fuera del cálculo. Los
       niveles se llevan muy por debajo de la punta: sin presiones de agua ni
       sifonamiento, y los dibujos no la pintan. */
    sinAgua: !!m.agua.sinAgua,
    nfT: m.agua.sinAgua ? SIN_AGUA : +m.agua.nfT, nfI: m.agua.sinAgua ? SIN_AGUA : +m.agua.nfI,
    /* el redactor puede decidir no tener en cuenta el sifonamiento (paso Agua) */
    conSif: !m.agua.sinAgua && m.agua.sif !== false,
    FS: 1.5, gM: +m.acero.gM, fyT: +m.acero.fyT, fyC: +m.acero.fyC,
    alfa: +m.hip.alfa, optMin: !!m.hip.optMin, optGrieta: !!m.hip.optGrieta,
    cortaDuracion: !!m.hip.cortaDuracion,              // 3.21.0: obra provisional de corta duración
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
  /* V09 (Auditoría VI, criterio del usuario): la tabla 2.1 del DB SE-C no da coeficiente para el
     equilibrio límite en situación extraordinaria (guiones). En voladizo, que se resuelve solo por
     equilibrio límite, se toma el de la situación persistente (1/0,6), del lado de la seguridad;
     antes se aplicaba el 0,8 de la fila de Winkler */
  inp.voladizoExtraordinario = !EX.manual && EX.marco === 'cte' && EX.situa === 'ex' && !inp.apoyos.length;
  if (inp.voladizoExtraordinario) inp.FS = Math.round(100 / 0.6) / 100;
  inp.q = inp.q * (EX.gQ || 1) / (EX.gG || 1);
  inp.gAccion = EX.gG || 1;
  inp.geo5 = EX.geo5 || null;
  /* con el Eurocódigo 7, el acero va por UNE-EN 1993-5 con γM0 sobre los esfuerzos de cálculo */
  if (EX.gM0) inp.gM = EX.gM0;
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
  const fases = fasesCalculo(hayCoh, inp);
  const A = fases.map(f => analizarFase(inp, estratos, f, sadmT, sadmC));
  const val = A.filter(a => a.ok);
  let gob = null;
  /* GT2-10: la situación de referencia es la de mayor momento (antes, la de mayor
     Mmax + D, que suma magnitudes distintas); la hinca es la mayor de todas las
     situaciones con solución y los perfiles candidatos, los que aguantan todas (GT2-07) */
  if (val.length) {
    gob = val.reduce((x, y) => (y.tab.E.Mmax > x.tab.E.Mmax ? y : x));
    const Dtodas = Math.max(...val.map(a => a.tab.D));
    if (Dtodas > gob.tab.D + 1e-9) {
      gob.tab.D = Dtodas; gob.tab.L = inp.H + Dtodas;
      gob.tab.hin = hincabilidad(inp, estratos, gob.P, gob.tab.L, 2.4, 0.015);
    }
    if (val.length > 1) gob.tab.cand = gob.tab.cand.filter(t => val.every(a => aguantaTablestaca(t, a.tab.E, inp, sadmT)));
    /* GT2-07 (elementos discretos): cada carril o perfil, con la menor separación que vale en
       todas las situaciones y la hinca y los esfuerzos de todas a esa separación. Antes la
       separación salía solo de la situación de referencia, y a corto plazo podía no haber
       equilibrio con ella (lo señalaba la comprobación de fases, pero no se resolvía) */
    if (val.length > 1) {
      gob.carriles = gob.carriles.map(cg => {
        const ps = val.map(a => (a.carriles || []).find(x => x.c.nom === cg.c.nom));
        if (ps.some(p => !p || !p.viable)) return { c: cg.c, viable: false };
        const s = Math.min(...ps.map(p => p.s));
        let vd = verificarDiscreto(cg.c, val, inp, estratos, s, Math.max(...ps.map(p => p.D)));
        if (!vd.verif.equilibrio || !Number.isFinite(vd.verif.Dnec)) return { c: cg.c, viable: false };
        if (Math.abs(vd.verif.Dnec - vd.D) > 1e-9) vd = verificarDiscreto(cg.c, val, inp, estratos, s, vd.verif.Dnec);
        if (!vd.verif.equilibrio) return { c: cg.c, viable: false };
        const { verif, ...resto } = vd;
        return resto;
      });
    }
  }

  const R = { modelo: m, inp, estratos, estratosCar: m.estratos, A, gob,
              sadmT, sadmC, hayCoh, EX, avisos: [...coeficientesPantalla(m.normativa).avisos, ...avisosSustitucion(EX.sustituciones)] };   // GT-02, GT-17
  /* 3.21.0 · obra provisional de corta duración: qué se ha dejado de comprobar */
  R.soloCortoPlazo = !!inp.cortaDuracion && hayCoh;
  if (R.soloCortoPlazo) {
    R.avisos.push('Obra provisional de corta duración: con estratos cohesivos solo se calcula el corto plazo '
      + '(sin drenaje, con cu); el largo plazo (drenado) no se comprueba. Es válido mientras la excavación esté '
      + 'abierta menos tiempo del que tarda el terreno en consolidar; el redactor debe justificarlo.'
      + (estratos.some(s => s.dr !== 'coh')
        ? ' Los estratos granulares drenan al momento y se calculan en efectivas igualmente.' : ''));
  } else if (inp.cortaDuracion) {
    R.avisos.push('Obra provisional de corta duración: no hay estratos cohesivos, así que solo existe la situación '
      + 'drenada y la opción no cambia el cálculo.');
  }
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

  /* Verificación de una longitud dada: la hinca deja de ser una incógnita. */
  const Vf = m.verif || {};
  R.modoVerif = !!Vf.activa && +Vf.L > inp.H;
  /* la longitud no la ha dado el redactor: la han alargado la estabilidad global o el sifonamiento */
  R.alargada = opciones.alargada ? { ...opciones.alargada } : null;
  /* ... o la ha igualado la otra combinación del enfoque 1 */
  R.porEnfoque1 = opciones.porEnfoque1 ? { ...opciones.porEnfoque1 } : null;
  if (R.modoVerif) {
    const Dv = +Vf.L - inp.H, k = factorSobreempotramiento(inp);
    const ok = A.filter(a => a.ok);
    const Dnec = Math.max(...ok.map(a => a.tab.D));
    const FSalc = opciones.rapido ? null : inp.geo5
      ? (inp.apoyos.length ? null : Math.min(...ok.map(a => fsAlcanzadoGEO5(a.P, inp, Dv))))
      : Math.min(...ok.map(a => fsAlcanzado(a.P, inp, Dv / k, 1)));
    gob.tab.verif = { Dv, Dnec, FSalc, Dmin: gob.tab.Dmin, equilibrio: Dv >= Dnec - 0.005 };
    gob.tab.D = Dv; gob.tab.L = +Vf.L;
    gob.tab.hin = hincabilidad(inp, estratos, gob.P, gob.tab.L, 2.4, 0.015);
    if (inp.apoyos.length > 0 && !inp.geo5) {
      gob.tab.E = aValorDeCalculo(winkler(inp, estratos, gob.P, Dv, 2.1 * 20000, inp.FS), inp.gAccion);
      gob.tab.Wreq = 1000 * gob.tab.E.Mmax / sadmT;
      gob.tab.cand = PERFILES.filter(t => aguantaTablestaca(t, gob.tab.E, inp, sadmT))
                             .sort((a, b) => a.peso - b.peso);
    }
  }

  /* Perfil adoptado. La referencia guardada en el proyecto es el NOMBRE, nunca un
     índice: así, ampliar o reordenar el catálogo no cambia los proyectos ya guardados. */
  const soloSBH = !!m.acero.soloSBH, sel = m.acero.perfil;
  let t0 = sel ? perfilPorNombre(sel) : null;
  if (sel && !t0) R.avisos.push('El perfil «' + sel + '» guardado en el proyecto no figura en los '
    + 'catálogos cargados; se ha vuelto a elegir perfil automáticamente.');
  /* Si ningún perfil aguanta, se enseña el más resistente con «No cumple» y un aviso:
     así el técnico ve cuánto le falta, en lugar de quedarse sin resultado. */
  const masResistente = lista => lista.slice().sort((a, b) => b.W - a.W)[0];
  const elegir = () => (soloSBH
    ? gob.tab.cand.find(t => t.propio) || masResistente(PERFILES.filter(t => t.propio))
    : gob.tab.cand[0] || masResistente(PERFILES));
  if (!t0) t0 = elegir();
  gob.tab.perfil = t0; gob.tab.soloSBH = soloSBH;
  const cap = t0 ? capacidad(t0, inp.grado, sadmT, inp.gM) : { M: 0, catalogo: false };
  gob.tab.cap = cap;
  gob.tab.cumple = !!t0 && cap.M >= gob.tab.E.Mmax;

  /* Rigidez real. Con apoyos, los esfuerzos dependen de EI, así que hay que iterar:
     se recalculan con la rigidez del perfil elegido y se vuelve a seleccionar. */
  const EIde = t => 2.1 * (t.I || t.W * t.h / 20);
  R.EIt = t0 ? EIde(t0) : 2.1 * gob.tab.Wreq * 400 / 20;
  /* con los criterios de GEO5 los esfuerzos salen de la estática y no dependen de EI */
  const conApoyos = inp.apoyos.length > 0 && !inp.geo5;
  if (conApoyos) {
    for (let it = 0; it < 3; it++) {
      gob.tab.E = aValorDeCalculo(winkler(inp, estratos, gob.P, gob.tab.D, R.EIt, inp.FS), inp.gAccion);
      gob.tab.Wreq = 1000 * gob.tab.E.Mmax / sadmT;
      gob.tab.cand = PERFILES.filter(t => aguantaTablestaca(t, gob.tab.E, inp, sadmT))
                             .sort((a, b) => a.peso - b.peso);
      /* La referencia es el NOMBRE del perfil. Aquí quedaba la búsqueda por
         índice de la versión antigua, que con un nombre daba undefined y
         descartaba en silencio la elección del usuario. */
      const nuevo = sel ? perfilPorNombre(sel) || t0 : elegir();
      if (!nuevo || (t0 && nuevo.nom === t0.nom)) { t0 = nuevo || t0; break; }
      t0 = nuevo; R.EIt = EIde(t0);
    }
    gob.tab.perfil = t0;
    Object.assign(cap, t0 ? capacidad(t0, inp.grado, sadmT, inp.gM) : { M: 0, catalogo: false });
    gob.tab.cumple = !!t0 && cap.M >= gob.tab.E.Mmax;
  }

  /* Desplazamiento en cabeza, que es de servicio: el perfil se elige por resistencia.
     Si el desplazamiento no llega, se busca el más ligero que cumpla también eso; con
     la casilla del paso Material se adopta y, sin ella, se sugiere. */
  const esTablestaca = m.acero.elemento === 'tablestaca';
  R.porDesp = null;
  if (!sel && t0 && esTablestaca && !opciones.rapido && EX.des > 0) {
    const relDe = EI => 100 * Math.abs(winkler(inp, estratos, gob.P, gob.tab.D, EI, 1).vHead) / 1000 / inp.H;
    const rel0 = relDe(R.EIt);
    if (rel0 > EX.des) {
      const buscar = lista => {
        for (const t of lista.filter(x => EIde(x) > R.EIt * 1.0001).sort((a, b) => a.peso - b.peso)) {
          const EI = EIde(t), rel = relDe(EI);
          if (rel > EX.des) continue;
          const E = conApoyos ? aValorDeCalculo(winkler(inp, estratos, gob.P, gob.tab.D, EI, inp.FS), inp.gAccion) : gob.tab.E;
          if (!aguantaTablestaca(t, E, inp, sadmT)) continue;
          return { t, E, rel };
        }
        return null;
      };
      const propio = soloSBH ? buscar(PERFILES.filter(t => t.propio)) : null;
      const hallado = soloSBH ? propio : buscar(PERFILES);
      const fuera = soloSBH && !propio ? buscar(PERFILES.filter(t => !t.propio)) : null;
      const pc = x => abajo(x) + ' %';
      const kg = t => Math.round(t.peso) + ' kg/m²';
      const lim = 'frente a ' + abajo(EX.des) + ' % de H admitido';
      if (m.acero.porDesp && hallado && gob.tab.cumple) {
        R.porDesp = { antes: t0.nom, relAntes: rel0, rel: hallado.rel };
        R.avisos.push('El perfil se ha elegido también por el desplazamiento en cabeza (casilla de Material): '
          + t0.nom + ', el más ligero por resistencia, daba ' + arriba(rel0) + ' % de H ' + lim + '; '
          + hallado.t.nom + ' (' + kg(hallado.t) + ') da ' + arriba(hallado.rel) + ' %.');
        t0 = hallado.t; R.EIt = EIde(t0);
        if (conApoyos) { gob.tab.E = hallado.E; gob.tab.Wreq = 1000 * gob.tab.E.Mmax / sadmT; }
        gob.tab.perfil = t0;
        Object.assign(cap, capacidad(t0, inp.grado, sadmT, inp.gM));
        gob.tab.cumple = cap.M >= gob.tab.E.Mmax;
      } else if (hallado) {
        R.avisos.push('El desplazamiento en cabeza no llega con ' + t0.nom + ' (' + arriba(rel0) + ' % de H ' + lim + '). '
          + 'Con ' + hallado.t.nom + ' (' + kg(hallado.t) + ') se cumpliría; si hay edificios o servicios cerca, '
          + 'marca «Elegir el perfil también por el desplazamiento» en Material.');
      } else {
        R.avisos.push('El desplazamiento en cabeza no llega (' + arriba(rel0) + ' % de H ' + lim + ') y ningún perfil'
          + (soloSBH ? ' del catálogo propio' : ' de los catálogos') + ' lo resuelve con esta hinca y estos apoyos'
          + (fuera ? '; fuera del catálogo propio, ' + fuera.t.nom + ' (' + kg(fuera.t) + ') sí lo cumpliría' : '')
          + (fuera ? '. Si hay edificios o servicios cerca, para usarlo desmarca «Limitar la elección automática al '
            + 'catálogo propio» y marca «Elegir el perfil también por el desplazamiento» en Material; si no, '
            + 'hace falta otro nivel de apoyo o reducir la altura libre.'
            : '. Si hay edificios o servicios cerca, hace falta otro nivel de apoyo o reducir la altura libre.'));
      }
    }
  }

  /* Ningún perfil aguanta: se dice, y si el límite es el catálogo propio, qué perfil de fuera valdría. */
  if (!sel && esTablestaca && !gob.tab.cumple) {
    const Mtxt = arriba(gob.tab.E.Mmax, 1) + ' kN·m/m';
    const fuera = soloSBH ? gob.tab.cand[0] : null;
    const muestra = t0 ? ': se muestra el más resistente, ' + t0.nom + ', que no cumple. ' : '. ';
    const salida = 'Hace falta añadir un nivel de apoyo, reducir la altura libre o cambiar de sistema.';
    R.avisos.push(soloSBH
      ? 'Ningún perfil de tablestaca del catálogo propio aguanta el momento de cálculo (' + Mtxt + ')' + muestra
        + (fuera ? 'Fuera del catálogo propio, el más ligero que cumple es ' + fuera.nom + ' (' + Math.round(fuera.peso)
          + ' kg/m²): para usarlo, desmarca «Limitar la elección automática al catálogo propio» en Material.'
          : 'Tampoco hay ninguno en los demás catálogos. ' + salida)
      : 'Ningún perfil de tablestaca de los catálogos cargados aguanta el momento de cálculo (' + Mtxt + ')' + muestra + salida);
  }
  if (!opciones.rapido && t0) {
    const am = alturaMaxima(inp, estratos, cap.M, hayCoh, R.EIt, vRdTablestaca(t0, inp.fyT, inp.fyT / inp.gM));   // M2-08
    gob.tab.Hmax = am ? am.H : null;
    gob.tab.HmaxInfo = am;
  } else if (!opciones.rapido) gob.tab.Hmax = null;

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
  /* GT2-11: aguantar es a flexión y a cortante (con su interacción); antes solo a flexión y se
     adoptaba un elemento que no pasaba a cortante aunque hubiera otro que sí */
  const cortaBien = x => {
    if (!x.E) return true;
    const VE = vRdElemento(x.c, inp.fyC, sadmC);
    return comprobarLey(x.E, VE.VRd, x.c.W * sadmC / 1000, x.s, VE.fAlma).cumple;
  };
  const aguanta = x => x.viable && x.M <= x.c.W * sadmC / 1000 * TOL && cortaBien(x);
  const porPeso = (a, b) => a.kgTot - b.kgTot;
  const viables = gob.carriles.filter(x => x.viable).sort(porPeso);
  const aptos = gob.carriles.filter(aguanta).sort(porPeso);
  let mj;
  if (R.modoVerif && m.acero.elemento !== 'tablestaca') {
    const sV = Math.max(+Vf.s || 0, 0.30), Dv = +Vf.L - inp.H;
    const cat = carrilSel ? [carrilSel] : discretosDe(inp.familia);
    const ev = cat.map(c => verificarDiscreto(c, A, inp, estratos, sV, Dv));
    const pasa = x => x.verif.equilibrio && x.verif.Dnec <= Dv + 0.005 && x.M <= x.c.W * sadmC / 1000 * TOL && cortaBien(x);
    mj = carrilSel ? ev[0] : (ev.filter(pasa).sort(porPeso)[0] || ev.sort((a, b) => a.c.W - b.c.W)[ev.length - 1]);
    /* con los criterios de GEO5, el FS del voladizo con el perfil del elemento discreto;
       en las ancladas GEO5 no tiene FS */
    const FSalc = opciones.rapido || !mj.verif.equilibrio ? null
      : inp.geo5
        ? (inp.apoyos.length ? null : Math.min(...A.filter(a => a.ok).map(a => fsAlcanzadoGEO5(perfilDiscreto(a.P, mj.f), inp, Dv))))
        : Math.min(...A.filter(a => a.ok).map(a => fsAlcanzado(a.P, inp, Dv / factorSobreempotramiento(inp), mj.f)));
    mj.verif.FSalc = FSalc;
    if (!carrilSel && !ev.some(pasa)) R.avisos.push('Ningún ' + nEl + ' del catálogo cumple con la longitud y la '
      + 'separación dadas: se muestra el de más módulo resistente.');
  } else if (carrilSel) {
    mj = gob.carriles.find(x => x.c.nom === carrilSel.nom && x.viable);
  } else {
    /* si ninguno aguanta se enseña el de más módulo resistente, como en la verificación
       y en las tablestacas: así el «No cumple» dice cuánto falta de verdad */
    mj = aptos[0] || viables.slice().sort((a, b) => a.c.W - b.c.W)[viables.length - 1];
    if (!aptos.length && viables.length && m.acero.elemento !== 'tablestaca')
      R.avisos.push('Ningún ' + nEl + ' del catálogo aguanta esta excavación ni siquiera a la '
        + 'separación mínima de 0,30 m. Se muestra el de más módulo resistente, que tampoco cumple: '
        + 'hace falta apuntalar, reducir la altura o pasar a tablestaca.');
  }
  R.mejorCarril = mj || null;

  R.tributario = repartoTributario(gob.P, inp, !!opciones.rotulaFondo)
    .map(t => ({ ...t, R: t.R * (inp.gAccion || 1) }));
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
  /* GT2-10 (elementos discretos): la hinca, la mayor que pide cualquier situación a la
     separación adoptada */
  if (R.elemento === 'carril' && mj && !R.modoVerif && A.length > 1) {
    const vd = verificarDiscreto(mj.c, A, inp, estratos, mj.s, mj.D);
    if (Number.isFinite(vd.verif.Dnec) && vd.verif.Dnec > mj.D + 0.005) {
      const D = vd.verif.Dnec;
      mj = { ...mj, D, L: inp.H + D, kgTot: mj.nCarr * (inp.H + D) * mj.c.kg };
      R.mejorCarril = mj;
    }
  }
  R.D = R.elemento === 'carril' ? mj.D : gob.tab.D;
  /* GT2-44: el Winkler de servicio del elemento discreto, con su ancho eficaz (antes iba con
     el de la pantalla continua) y con la hinca definitiva */
  if (mj) R.despC = winkler(inp, estratos, gob.P, mj.D, 2.1 * mj.c.Ix / mj.s, 1, mj.f);
  R.verif = R.modoVerif ? (R.elemento === 'carril' ? mj.verif : gob.tab.verif) : null;
  /* GT2-45 y GT2-07: la solución adoptada, en cada situación (CP y LP) */
  R.fases = comprobarFases(R, A, inp, estratos, conApoyos);
  /* GT2-13: la reacción de cada apoyo, por su índice (antes se buscaba la primera a menos de
     0,3 m: dos apoyos cercanos se quedaban con la misma), y la mayor entre el modelo de la
     pantalla continua y el elemento adoptado en cada situación */
  const reacDe = (lista, i, a) => {
    if (!Array.isArray(lista) || !lista.length) return 0;
    if (lista.length === inp.apoyos.length) return lista[i] ? lista[i].R || 0 : 0;
    const w = lista.reduce((b, r) => (Math.abs(r.z - a.z) < Math.abs(b.z - a.z) ? r : b));
    return Math.abs(w.z - a.z) < 0.3 ? w.R || 0 : 0;
  };
  /* V14 (Auditoría VI): en los tirantes, también la reacción del modelo de servicio (SE-C 9.2 (2):
     el anclaje se proyecta con la mayor de las cargas a las que va a estar sometido). Va en la
     misma base que las de estabilidad: la de servicio es característica y estas llevan gAccion. */
  const servicio = R.elemento === 'carril' ? R.despC : R.desp;
  const gAcc = inp.gAccion || 1;
  R.apoyosProyecto = inp.apoyos.map((a, i) => {
    const Rw = Math.max(reacDe(gob.tab.E.reacciones, i, a), ...R.fases.map(f => reacDe(f.reacciones, i, a)));
    const t = R.tributario[i];
    const Rels = a.tipo === 'anclaje' && servicio && servicio.conv !== false ? reacDe(servicio.reacciones, i, a) : 0;
    const R0 = Math.max(Rw, t ? t.R : 0);
    return { z: a.z, tipo: a.tipo, Rw, Rt: t ? t.R : 0, Rels, R: Math.max(R0, Rels * gAcc),
             gobiernaServicio: Rels * gAcc > R0 + 1e-9 };
  });
  R.despElem = R.elemento === 'carril' ? R.despC : R.desp;

  /* Tirantes: con la hinca ya decidida se puede situar la cuña activa y, con
     ella, la longitud libre. Su componente vertical baja a la punta, así que
     entra en el equilibrio vertical de la pantalla. */
  /* IX-01 (Auditoría IX): la longitud de la viga de atado continua que reparte la reacción entre
     las piezas; sin viga de atado (o en un foso) cada pieza recoge su ancho tributario */
  R.inp.LmViga = m.tipo !== 'foso' && (m.atado || {}).usar !== false ? +R.inp.Lm || 0 : 0;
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
    /* si el bloque no llega, se alargan los tirantes que fallan */
    R.kranz = kranzAlargando(R, m.anclaje || {}, provis ? 1.3 : 1.5, DZ);
  }
  /* Codales: de la reacción por metro al perfil y a cuántos hacen falta. */
  R.codales = calcularCodales(R, m.codal || {});
  /* La viga de atado va después: necesita saber cada cuánto están las piezas
     que ata, y eso lo acaban de decidir los dos cálculos anteriores. */
  R.atado = calcularAtado(R, m.atado || {});

  R.glob = globalDe(R, R.D);                       // GT-10
  R.dic = dictamen(R);
  const sif = R.dic.C.FSsif;
  if (!inp.conSif && sif !== null && sif < EX.sif - 1e-9) {
    const [a, b] = minimo(sif, EX.sif);
    R.avisos.push('El sifonamiento no se tiene en cuenta (casilla del paso Agua) y no llegaría: FS = ' + a
      + ' frente a ' + b + ' exigido. Es una decisión del redactor que hay que justificar en el proyecto: '
      + 'agotamiento por fuera del recinto, un estrato impermeable bajo la punta o agua del intradós por '
      + 'debajo de la punta, sin flujo hacia el fondo de la excavación.');
  }
  return R;
}
