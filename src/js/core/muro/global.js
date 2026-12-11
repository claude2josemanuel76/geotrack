/* ============================================================
   HINCA Suite · Muros de hormigón · Estabilidad global
   ------------------------------------------------------------
   Bishop simplificado con círculos que pasan por debajo de la
   zapata (y del diente): el muro va entero dentro de la masa que
   desliza, como un cuerpo rígido. Se busca el círculo pésimo en
   una malla de centros y radios y se afina alrededor del mejor.
   El deslizamiento es hacia delante (hacia el lado visto).
   ============================================================ */
import { estratoEn, alturaTerreno } from '../calculo.js';
import { GW } from './empujes.js';

const rad = g => g * Math.PI / 180;

/* ¿Es hormigón el punto (x, y)? Zapata, diente o alzado. */
function esMuro(G, x, y) {
  if (x >= 0 && x <= G.B && y >= 0 && y <= G.hz) return true;
  if (G.diente && x >= G.diente.x0 && x <= G.diente.x1 && y >= -G.diente.h && y < 0) return true;
  if (y > G.hz && y <= G.Htot) {
    const t = (y - G.hz) / G.H;
    const xf = G.xF0 + (G.xF1 - G.xF0) * t, xb = G.xB0 + (G.xB1 - G.xB0) * t;
    return x >= xf && x <= xb;
  }
  return false;
}

function preparar(ctx) {
  const { G, agua, cargas } = ctx;
  const ywT = G.Htot - agua.nfT, ywF = G.yF - agua.nfI;
  const sueloTop = x => (x >= G.xB1 ? G.Htot + alturaTerreno(G.terreno, x - G.xB1) : G.yF);
  const top = x => Math.max(sueloTop(x), x >= 0 && x <= G.B ? G.hz : -Infinity,
    x >= Math.min(G.xF0, G.xF1) && x <= Math.max(G.xB0, G.xB1) ? G.Htot : -Infinity);
  const yw = x => (x >= G.B ? ywT : x <= 0 ? ywF : ywF + (ywT - ywF) * x / G.B);
  const q = +cargas.q || 0, F = cargas.franja || {};
  const fa = G.xB1 + (+F.a || 0), fb = fa + (+F.b || 0);
  const sobre = x => (x >= G.xB1 ? q + (+F.q > 0 && x >= fa && x <= fb ? +F.q : 0) : 0);
  return { ywT, ywF, sueloTop, top, yw, sobre };
}

function bishop(ctx, P, fase, xc, yc, R, ns, dyCol, o = {}) {
  const maxIt = o.maxIt || 200, tol = o.tol || 1e-4;
  const { G, estratos, mat } = ctx;
  const gc = mat.peso || 25;
  /* el círculo tiene que pasar por debajo del muro */
  const yMin = G.diente ? -G.diente.h : 0;
  const esquinas = [[0, 0], [G.B, 0]];
  if (G.diente) esquinas.push([G.diente.x0, yMin], [G.diente.x1, yMin]);
  /* las esquinas inferiores del muro tienen que quedar dentro del círculo: si una
     queda fuera, el arco corta el hormigón */
  for (const [x, y] of esquinas) if ((x - xc) ** 2 + (y - yc) ** 2 > R * R) return null;
  /* tramo de superficie que corta: de delante (x1) a detrás (x2) */
  const yArc = x => yc - Math.sqrt(Math.max(R * R - (x - xc) ** 2, 0));
  const paso = Math.max(R / 200, 0.02);
  let x1 = null, x2 = null;
  for (let x = xc - R + paso; x < xc + R; x += paso) {
    if (yArc(x) < P.top(x)) { if (x1 === null) x1 = x; x2 = x; }
  }
  if (x1 === null || x2 - x1 < 0.5 || x1 > 0 || x2 < G.B) return null;
  const b = (x2 - x1) / ns;
  const sl = [];
  for (let k = 0; k < ns; k++) {
    const x = x1 + (k + 0.5) * b;
    const yb = yArc(x), yt = P.top(x);
    if (yt - yb < 0.01) continue;
    /* peso de la columna: suelo o hormigón */
    let W = 0;
    const ywx = P.yw(x);
    for (let y = yb + dyCol / 2; y < yt; y += dyCol) {
      const h = Math.min(dyCol, yt - (y - dyCol / 2));
      if (esMuro(G, x, y)) W += gc * h;
      else if (y < P.sueloTop(x)) {
        const L = estratoEn(estratos, Math.max(G.Htot - y, 0));
        W += (y < ywx ? L.gs : L.g) * h;
      }
    }
    W = W * b + P.sobre(x) * b;
    const L = estratoEn(estratos, Math.max(G.Htot - yb, 0));
    const und = fase === 'CP' && L.dr === 'coh' && L.cu > 0;
    const c = und ? L.cu : L.c, tp = und ? 0 : Math.tan(rad(L.phi));
    const u = und ? 0 : Math.max(ywx - yb, 0) * GW;
    const sa = (x - xc) / R, ca = Math.sqrt(Math.max(1 - sa * sa, 0));
    if (ca < 0.15) continue;
    sl.push({ b, W, c, tp, u, sa, ca });
  }
  if (sl.length < ns / 3) return null;
  const mot = sl.reduce((s, q) => s + q.W * q.sa, 0);
  if (mot <= 0.1) return null;
  let FS = 1.5, residuo = Infinity, it = 0, convergido = false;
  for (; it < maxIt; it++) {
    let res = 0;
    for (const q of sl) {
      const ma = Math.max(q.ca + q.sa * q.tp / FS, 0.2);
      res += (q.c * q.b + Math.max(q.W - q.u * q.b, 0) * q.tp) / ma;
    }
    const nf = res / mot;
    residuo = Math.abs(nf - FS);
    if (residuo < tol) { FS = nf; convergido = true; it++; break; }
    FS = 0.5 * FS + 0.5 * nf;
    /* GT-05/GT-26: ni el muy estable ni el colapso se descartan; son cotas */
    if (FS > 30) return { FS, xc, yc, R, x1, x2, acotado: 'alto', cota: 30, convergido: true, iteraciones: it + 1, residuo };
    if (FS < 0.05) return { FS: Math.max(nf, 0), xc, yc, R, x1, x2, acotado: 'colapso', cota: 0.05, convergido: true, iteraciones: it + 1, residuo };
  }
  /* GT-06: sin converger se devuelve marcado y la búsqueda no lo toma */
  return { FS, xc, yc, R, x1, x2, convergido, iteraciones: it, residuo };
}

/* GT-14 · Dominio de la búsqueda del muro: centros xc = B/2 + i·Ht/4, i ∈ [−6·e, 12·e];
   alturas yc = hz + j·Ht/4, j ∈ [1, 10·e]; radios del mínimo que abarca la zapata (y el diente)
   a +5·Ht/4. Afinado en dos rondas alrededor del mejor. Si el pésimo afinado cae en el borde se
   amplía (e = 2, luego 4); si sigue en el borde, no es fiable. Solo círculos bajo la zapata. */
export const DOMINIO_GLOBAL_MURO = { ix: [-6, 12], iy: 10, nr: 6, ampliaciones: [1, 2, 4] };
function buscar(ctx, fase, o = {}) {
  const amp = o.ampliaciones || DOMINIO_GLOBAL_MURO.ampliaciones;
  let r = null;
  for (let i = 0; i < amp.length; i++) {
    r = buscarEn(ctx, fase, o, amp[i]);
    if (!r) return null;
    r.ampliaciones = i;
    if (!r.enBorde) break;
  }
  if (r.enBorde) r.fiable = false;
  return r;
}
function buscarEn(ctx, fase, o, e) {
  const { G } = ctx;
  const P = preparar(ctx);
  const Ht = Math.max(G.Htot, 1);
  let best = null, noConv = 0, minNoConv = Infinity;
  const prueba = (xc, yc, R, ns, dy) => {
    const r = bishop(ctx, P, fase, xc, yc, R, ns, dy, o);
    if (r && !r.convergido) { noConv++; minNoConv = Math.min(minNoConv, r.FS); return; }   // GT-06
    if (r && (!best || r.FS < best.FS)) best = r;
  };
  const yMin = G.diente ? -G.diente.h : 0;
  const rMin = (xc, yc) => Math.max(Math.hypot(xc, yc - 0), Math.hypot(xc - G.B, yc - 0),
                                    Math.hypot(xc - G.B / 2, yc - yMin)) + 0.05;
  const D0 = DOMINIO_GLOBAL_MURO, i0 = D0.ix[0] * e, i1 = D0.ix[1] * e, j1 = D0.iy * e;
  /* GT2-28: los radios también se amplían con el dominio, y el afinado no sale de él */
  const p = Ht / 4, nR = D0.nr * e, xMin = G.B / 2 + i0 * p, xMax = G.B / 2 + i1 * p, yMax = G.hz + j1 * p;
  const dentro = (xc, yc, R) => xc >= xMin - 1e-9 && xc <= xMax + 1e-9 && yc >= G.hz + p - 1e-9 && yc <= yMax + 1e-9
    && R >= rMin(xc, yc) - 1e-9 && R <= rMin(xc, yc) + (nR - 1) * p + 1e-9;
  for (let ix = i0; ix <= i1; ix++) {
    const xc = G.B / 2 + ix * Ht / 4;
    for (let iy = 1; iy <= j1; iy++) {
      const yc = G.hz + iy * Ht / 4;
      const r0 = rMin(xc, yc);
      for (let ir = 0; ir < nR; ir++) prueba(xc, yc, r0 + ir * Ht / 4, 30, 0.1);
    }
  }
  if (!best) return null;
  /* afinado alrededor del mejor */
  for (let ronda = 0; ronda < 2; ronda++) {
    const b0 = best, d = Ht / (8 * (ronda + 1));
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) {
      const xc = b0.xc + i * d, yc = b0.yc + j * d, R = b0.R + k * d;
      if (!dentro(xc, yc, R)) continue;
      prueba(xc, yc, R, 40, 0.05);
    }
  }
  /* GT-06: si algún círculo sin converger iba por debajo del pésimo, el pésimo no es fiable */
  if (best) { best.noConv = noConv; best.minNoConv = isFinite(minNoConv) ? minNoConv : null; best.fiable = !(minNoConv < best.FS); }
  /* GT-14: ¿en el borde? (a menos de medio paso del último nudo) */
  if (best) {
    best.enBorde = best.xc <= xMin + p / 2 || best.xc >= xMax - p / 2 || best.yc >= yMax - p / 2
      || best.R >= rMin(best.xc, best.yc) + (nR - 1) * p - p / 2;
    best.dominio = { xMin, xMax, yMin: G.hz + p, yMax, escala: e };
  }
  return best;
}

/** El círculo pésimo entre las fases que se calculen. */
export function estabilidadGlobalMuro(ctx, fases, o = {}) {
  return combinarFasesGlobal(fases.map(f => ({ fase: f, r: buscar(ctx, f, o) })));
}

/**
 * GT2-27 · Junta los resultados de cada situación: manda el menor FS, basta una no fiable
 * para que el conjunto no lo sea, y una situación sin círculo válido NO se pierde: queda
 * en sinCirculo y el dictamen la da por no resuelta (antes se quedaba la otra y la global
 * salía resuelta). Sin ningún círculo, null, como antes.
 * @param {{fase:string, r:object|null}[]} lista
 */
export function combinarFasesGlobal(lista) {
  const con = lista.filter(x => x.r);
  if (!con.length) return null;
  const peor = con.reduce((a, b) => (b.r.FS < a.r.FS ? b : a));
  return { ...peor.r, fase: peor.fase,
           fiable: con.every(x => x.r.fiable !== false),
           sinCirculo: lista.filter(x => !x.r).map(x => x.fase),
           porFase: lista.map(x => ({ fase: x.fase, FS: x.r ? x.r.FS : null, fiable: x.r ? x.r.fiable !== false : false })) };
}
