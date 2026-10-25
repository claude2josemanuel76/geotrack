/* ============================================================
   HINCA Suite · Losas · Placa sobre apoyo elástico
   ------------------------------------------------------------
   Elementos finitos de placa delgada (Kirchhoff) rectangulares
   de Bogner-Fox-Schmit: cuatro nodos con cuatro grados de
   libertad cada uno —w, ∂w/∂x, ∂w/∂y y ∂²w/∂x∂y—, funciones de
   forma producto de cúbicas de Hermite. Es un elemento conforme
   (la flecha y sus pendientes son continuas entre elementos), el
   más preciso para mallas rectangulares.

   El terreno es un apoyo de Winkler-Pasternak: C1 (kN/m³) reacciona
   a la flecha y C2 (kN/m) a su curvatura, como una capa de cortante
   que reparte la carga a los lados. Fuera de la losa esa capa sigue,
   y su efecto se recoge con un muelle lineal √(C1·C2) en el borde.
   El terreno puede trabajar sin tracciones: donde la losa se
   levanta, deja de apoyar, y se itera hasta que la zona apoyada
   no cambia.

   Convenios: x, y en planta (m); w positiva hacia abajo (asiento,
   m); cargas positivas hacia abajo (kN, kN/m, kPa). Momentos por
   metro, positivos con tracción en la cara inferior.
   ============================================================ */
import { intervalo } from './malla.js';

/* ---------- cúbicas de Hermite en un tramo de longitud a ----------
   [valor en 0, pendiente en 0, valor en 1, pendiente en 1], con sus
   derivadas respecto de la coordenada física (x = ξ·a). */
function hermite(t, a) {
  const t2 = t * t, t3 = t2 * t;
  return {
    v:  [1 - 3 * t2 + 2 * t3, a * (t - 2 * t2 + t3), 3 * t2 - 2 * t3, a * (-t2 + t3)],
    d1: [(-6 * t + 6 * t2) / a, 1 - 4 * t + 3 * t2, (6 * t - 6 * t2) / a, -2 * t + 3 * t2],
    d2: [(-6 + 12 * t) / (a * a), (-4 + 6 * t) / a, (6 - 12 * t) / (a * a), (-2 + 6 * t) / a],
    d3: [12 / (a * a * a), 6 / (a * a), -12 / (a * a * a), 6 / (a * a)],
  };
}

/* Nodos del elemento en el orden (0,0), (1,0), (1,1), (0,1); en cada uno, los
   índices de las cúbicas de x e y que dan valor (0 ó 2) y pendiente (1 ó 3). */
const ESQ = [[0, 0], [1, 0], [1, 1], [0, 1]];

/**
 * Las 16 funciones de forma y sus derivadas en el punto (ξ, η) de un
 * elemento a × b. Devuelve vectores de 16 componentes.
 */
export function forma(xi, eta, a, b, orden = 2) {
  const X = hermite(xi, a), Y = hermite(eta, b);
  const N = new Float64Array(16), Nx = new Float64Array(16), Ny = new Float64Array(16);
  const Nxx = new Float64Array(16), Nyy = new Float64Array(16), Nxy = new Float64Array(16);
  const Nxxx = orden > 2 ? new Float64Array(16) : null, Nyyy = orden > 2 ? new Float64Array(16) : null;
  const Nxxy = orden > 2 ? new Float64Array(16) : null, Nxyy = orden > 2 ? new Float64Array(16) : null;
  for (let k = 0; k < 4; k++) {
    const [ix, iy] = ESQ[k];
    const vx = 2 * ix, sx = 2 * ix + 1, vy = 2 * iy, sy = 2 * iy + 1;
    /* w, w_x, w_y, w_xy del nodo k */
    const pares = [[vx, vy], [sx, vy], [vx, sy], [sx, sy]];
    for (let g = 0; g < 4; g++) {
      const [px, py] = pares[g], j = 4 * k + g;
      N[j] = X.v[px] * Y.v[py];
      Nx[j] = X.d1[px] * Y.v[py];
      Ny[j] = X.v[px] * Y.d1[py];
      Nxx[j] = X.d2[px] * Y.v[py];
      Nyy[j] = X.v[px] * Y.d2[py];
      Nxy[j] = X.d1[px] * Y.d1[py];
      if (orden > 2) {
        Nxxx[j] = X.d3[px] * Y.v[py];
        Nyyy[j] = X.v[px] * Y.d3[py];
        Nxxy[j] = X.d2[px] * Y.d1[py];
        Nxyy[j] = X.d1[px] * Y.d2[py];
      }
    }
  }
  return { N, Nx, Ny, Nxx, Nyy, Nxy, Nxxx, Nyyy, Nxxy, Nxyy };
}

/* Gauss de 4 puntos en [0, 1]: exacto hasta grado 7, que es lo que piden las
   matrices de masa (Winkler) de un elemento bicúbico. */
const G4 = (() => {
  const p = [-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526];
  const w = [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538];
  return p.map((x, i) => ({ t: (x + 1) / 2, w: w[i] / 2 }));
})();

/**
 * Matrices de un elemento a × b: rigidez a flexión (por unidad de D), y las del
 * terreno por unidad de C1 (Winkler) y de C2 (Pasternak) en cada punto de Gauss
 * por separado, para poder quitar el terreno donde la losa se levanta.
 */
const CACHE = new Map();
export function matricesElemento(a, b, nu) {
  const clave = a.toFixed(6) + '·' + b.toFixed(6) + '·' + nu;
  if (CACHE.has(clave)) return CACHE.get(clave);
  const K = new Float64Array(256);
  const puntos = [];
  for (const gx of G4) for (const gy of G4) {
    const f = forma(gx.t, gy.t, a, b);
    const dA = gx.w * gy.w * a * b;
    /* curvaturas κ = [w_xx, w_yy, 2·w_xy]; D·[[1, ν, 0], [ν, 1, 0], [0, 0, (1−ν)/2]] */
    for (let i = 0; i < 16; i++) {
      const bi0 = f.Nxx[i], bi1 = f.Nyy[i], bi2 = 2 * f.Nxy[i];
      const ci0 = bi0 + nu * bi1, ci1 = nu * bi0 + bi1, ci2 = (1 - nu) / 2 * bi2;
      for (let j = i; j < 16; j++) {
        const v = (ci0 * f.Nxx[j] + ci1 * f.Nyy[j] + ci2 * 2 * f.Nxy[j]) * dA;
        K[16 * i + j] += v;
        if (j !== i) K[16 * j + i] += v;
      }
    }
    /* terreno en este punto: N·Nᵀ (Winkler) y ∇N·∇Nᵀ (Pasternak), por dA */
    const W = new Float64Array(136), P = new Float64Array(136);   // triángulo superior
    let k = 0;
    for (let i = 0; i < 16; i++) for (let j = i; j < 16; j++, k++) {
      W[k] = f.N[i] * f.N[j] * dA;
      P[k] = (f.Nx[i] * f.Nx[j] + f.Ny[i] * f.Ny[j]) * dA;
    }
    puntos.push({ xi: gx.t, eta: gy.t, N: f.N, dA, W, P });
  }
  const r = { K, puntos };
  CACHE.set(clave, r);
  return r;
}

/* ============================================================
   Sistema en banda simétrico
   ============================================================ */
class Banda {
  constructor(n, bw) {
    this.n = n; this.bw = bw;
    this.a = new Float64Array(n * (bw + 1));            // a[i·(bw+1) + (j − i)], j ≥ i
  }
  add(i, j, v) {
    if (j < i) { const t = i; i = j; j = t; }
    const d = j - i;
    if (d > this.bw) throw new Error('fuera de la banda');
    this.a[i * (this.bw + 1) + d] += v;
  }
  /* Cholesky LDLᵀ en banda, en el sitio. Cada fila i recibe, de cada fila k
     anterior que la toca, el tramo contiguo L_ik·d_k·L_jk: un bucle sobre
     memoria seguida, que es lo que JavaScript hace deprisa. */
  factorizar() {
    const { n, bw, a } = this, w = bw + 1;
    for (let i = 0; i < n; i++) {
      const fi = i * w;
      for (let k = Math.max(0, i - bw); k < i; k++) {
        const fk = k * w, off = i - k;
        const lik = a[fk + off];
        if (lik === 0) continue;
        const t = lik * a[fk], lim = bw - off, base = fk + off;
        for (let d = 0; d <= lim; d++) a[fi + d] -= t * a[base + d];
      }
      let dii = a[fi];
      if (!(Math.abs(dii) > 1e-14)) dii = 1e-14;
      a[fi] = dii;
      const inv = 1 / dii, dMax = Math.min(bw, n - 1 - i);
      for (let d = 1; d <= dMax; d++) a[fi + d] *= inv;
    }
  }
  copia() {
    const b = new Banda(this.n, this.bw);
    b.a.set(this.a);
    return b;
  }
  resolver(b) {
    const { n, bw, a } = this, w = bw + 1;
    const x = Float64Array.from(b);
    for (let i = 0; i < n; i++) {                      // L·y = b
      const k0 = Math.max(0, i - bw);
      let s = x[i];
      for (let k = k0; k < i; k++) s -= a[k * w + (i - k)] * x[k];
      x[i] = s;
    }
    for (let i = 0; i < n; i++) x[i] /= a[i * w];      // D·z = y
    for (let i = n - 1; i >= 0; i--) {                 // Lᵀ·x = z
      const jMax = Math.min(n - 1, i + bw);
      let s = x[i];
      for (let j = i + 1; j <= jMax; j++) s -= a[i * w + (j - i)] * x[j];
      x[i] = s;
    }
    return x;
  }
}

/* ============================================================
   Cálculo de la placa
   ============================================================ */
/**
 * @param {object} malla  {nodos: [{x, y}], elementos: [{n: [4 nodos], a, b, x0, y0}], bordes: [{n1, n2, L}]}
 * @param {object} o
 *   D        rigidez a flexión E·h³/(12(1−ν²)), kN·m
 *   nu       coeficiente de Poisson del hormigón
 *   C1, C2   del terreno (kN/m³, kN/m); constantes o funciones (x, y) → valor
 *   q        carga repartida uniforme (kPa) sobre toda la losa
 *   puntos   [{x, y, P}] cargas puntuales (kN)
 *   apoyos   [{nodo, gdl: 0..3, k}] muelles en grados de libertad (kN/m o kN·m/rad)
 *   vigas    [{nodos: [en orden a lo largo de la viga], giro: 1 (viga en x) ó 2 (en y), EI (kN·m²)}]:
 *            un muro sobre la losa que la rigidiza a lo largo de su línea
 *   sinTraccion   el terreno no tira de la losa
 *   borde    con el muelle √(C1·C2) en el contorno
 * Cada elemento puede traer frac, la parte de su superficie dentro de la losa
 * (junto a un lado inclinado): escala su carga repartida y su terreno.
 */
export function calcularPlaca(malla, o) {
  const { nodos, elementos } = malla;
  const nn = nodos.length, n = 4 * nn;
  const nu = o.nu ?? 0.2;
  const C1f = typeof o.C1 === 'function' ? o.C1 : () => o.C1 || 0;
  const C2f = typeof o.C2 === 'function' ? o.C2 : () => o.C2 || 0;
  /* ancho de banda en grados de libertad */
  let bwN = 0;
  for (const e of elementos) {
    const mn = Math.min(...e.n), mx = Math.max(...e.n);
    bwN = Math.max(bwN, mx - mn);
  }
  const bw = 4 * bwN + 3;

  /* cargas: uniforme por elemento y puntuales donde caigan */
  const F = new Float64Array(n);
  const q = +o.q || 0;
  const qf = typeof o.qElemento === 'function' ? o.qElemento : null;
  elementos.forEach((e, ie) => {
    const qe = (q + (qf ? qf(e, ie) : 0)) * (e.frac ?? 1);
    if (!qe) return;
    const M = matricesElemento(e.a, e.b, nu);
    for (const p of M.puntos) for (let i = 0; i < 16; i++) F[4 * e.n[i >> 2] + (i & 3)] += qe * p.N[i] * p.dA;
  });
  for (const p of o.puntos || []) {
    const r = localizar(malla, p.x, p.y);
    if (!r) continue;
    const e = elementos[r.ie], f = forma(r.xi, r.eta, e.a, e.b);
    for (let i = 0; i < 16; i++) F[4 * e.n[i >> 2] + (i & 3)] += p.P * f.N[i];
  }

  /* zona apoyada: por punto de Gauss de cada elemento, y por nodo de borde */
  const apoyaGP = elementos.map(() => new Uint8Array(16).fill(1));
  const bordes = o.borde ? (malla.bordes || []) : [];
  const apoyaB = new Uint8Array(bordes.length).fill(1);
  /* C1 y C2 en el centro de cada elemento, por la parte que apoya */
  const c1e = elementos.map(e => C1f(e.x0 + e.a / 2, e.y0 + e.b / 2) * (e.frac ?? 1));
  const c2e = elementos.map(e => C2f(e.x0 + e.a / 2, e.y0 + e.b / 2) * (e.frac ?? 1));

  /* la placa y los apoyos no cambian de una iteración a otra: se montan una vez */
  const gdl = elementos.map(e => e.n.flatMap(nd => [4 * nd, 4 * nd + 1, 4 * nd + 2, 4 * nd + 3]));
  const base = new Banda(n, bw);
  elementos.forEach((e, ie) => {
    const M = matricesElemento(e.a, e.b, nu);
    const Dm = typeof o.D === 'function' ? o.D(e, ie) : o.D;
    const g = gdl[ie];
    for (let i = 0; i < 16; i++) for (let j = i; j < 16; j++) {
      const v = Dm * M.K[16 * i + j];
      if (v !== 0) base.add(g[i], g[j], v);
    }
  });
  for (const ap of o.apoyos || []) base.add(4 * ap.nodo + ap.gdl, 4 * ap.nodo + ap.gdl, ap.k);
  /* muros rígidos: vigas de Euler-Bernoulli con la flecha y el giro a lo largo
     de su línea (θ = ∂w/∂x en x, ∂w/∂y en y) */
  for (const v of o.vigas || []) {
    for (let k = 0; k + 1 < v.nodos.length; k++) {
      const na = v.nodos[k], nb = v.nodos[k + 1];
      const L = Math.hypot(nodos[nb].x - nodos[na].x, nodos[nb].y - nodos[na].y);
      if (!(L > 1e-9)) continue;
      const c = v.EI / (L * L * L), g = [4 * na, 4 * na + v.giro, 4 * nb, 4 * nb + v.giro];
      const kv = [[12, 6 * L, -12, 6 * L], [6 * L, 4 * L * L, -6 * L, 2 * L * L],
                  [-12, -6 * L, 12, -6 * L], [6 * L, 2 * L * L, -6 * L, 4 * L * L]];
      for (let i = 0; i < 4; i++) for (let j = i; j < 4; j++) base.add(g[i], g[j], c * kv[i][j]);
    }
  }

  let u = null, iter = 0, cambio = true;
  while (cambio && iter < 40) {
    iter++;
    const A = base.copia();
    elementos.forEach((e, ie) => {
      const M = matricesElemento(e.a, e.b, nu);
      const g = gdl[ie];
      const c1 = c1e[ie], c2 = c2e[ie];
      if (c1 > 0 || c2 > 0) {
        M.puntos.forEach((p, ip) => {
          if (!apoyaGP[ie][ip]) return;
          let k = 0;
          for (let i = 0; i < 16; i++) for (let j = i; j < 16; j++, k++) {
            const v = c1 * p.W[k] + c2 * p.P[k];
            if (v !== 0) A.add(g[i], g[j], v);
          }
        });
      }
    });
    /* el terreno de fuera de la losa: muelle √(C1·C2) a lo largo del borde, con
       el reparto consistente de una barra de cúbicas (aquí, nodal) */
    bordes.forEach((b, ib) => {
      if (!apoyaB[ib]) return;
      const kb = Math.sqrt(Math.max(C1f(b.xm, b.ym), 0) * Math.max(C2f(b.xm, b.ym), 0)) * b.L / 2 * (b.f ?? 1);
      if (!(kb > 0)) return;
      A.add(4 * b.n1, 4 * b.n1, kb);
      A.add(4 * b.n2, 4 * b.n2, kb);
    });
    A.factorizar();
    u = A.resolver(F);

    cambio = false;
    if (o.sinTraccion) {
      elementos.forEach((e, ie) => {
        const M = matricesElemento(e.a, e.b, nu);
        M.puntos.forEach((p, ip) => {
          let w = 0;
          for (let i = 0; i < 16; i++) w += p.N[i] * u[4 * e.n[i >> 2] + (i & 3)];
          const ap = w > 0 ? 1 : 0;
          if (ap !== apoyaGP[ie][ip]) { apoyaGP[ie][ip] = ap; cambio = true; }
        });
      });
      bordes.forEach((b, ib) => {
        const ap = (u[4 * b.n1] + u[4 * b.n2]) / 2 > 0 ? 1 : 0;
        if (ap !== apoyaB[ib]) { apoyaB[ib] = ap; cambio = true; }
      });
    }
  }

  /* fracción de la superficie que se ha despegado, y la reacción total del
     terreno (la capa de cortante no suma: ∫C2·∇w·∇1 = 0), para el equilibrio */
  let Atot = 0, Asep = 0, reaccion = 0, reaccionBorde = 0;
  elementos.forEach((e, ie) => {
    const M = matricesElemento(e.a, e.b, nu);
    M.puntos.forEach((p, ip) => {
      Atot += p.dA;
      if (!apoyaGP[ie][ip]) { Asep += p.dA; return; }
      let w = 0;
      for (let i = 0; i < 16; i++) w += p.N[i] * u[4 * e.n[i >> 2] + (i & 3)];
      reaccion += c1e[ie] * w * p.dA;
    });
  });
  bordes.forEach((b, ib) => {
    if (!apoyaB[ib]) return;
    const kb = Math.sqrt(Math.max(C1f(b.xm, b.ym), 0) * Math.max(C2f(b.xm, b.ym), 0)) * b.L / 2 * (b.f ?? 1);
    reaccionBorde += kb * (u[4 * b.n1] + u[4 * b.n2]);
  });
  /* lo que toman los apoyos puntuales (pilotes) en la flecha */
  let reaccionApoyos = 0;
  const reaccionesApoyo = (o.apoyos || []).map(ap => {
    const R = ap.gdl === 0 ? ap.k * u[4 * ap.nodo] : 0;
    reaccionApoyos += R;
    return R;
  });
  let carga = 0;
  for (let k = 0; k < nn; k++) carga += F[4 * k];

  return { u, iter, convergido: !cambio, apoyaGP, apoyaB, c1e, c2e,
           despegue: Atot > 0 ? Asep / Atot : 0, nu, D: o.D, F,
           reaccion: reaccion + reaccionBorde + reaccionApoyos, reaccionBorde, reaccionApoyos, reaccionesApoyo,
           reaccionTerreno: reaccion + reaccionBorde, carga };
}

/** Elemento y coordenadas locales de un punto de la planta. */
export function localizar(malla, x, y) {
  const { elementos } = malla;
  const local = (ie) => {
    const e = elementos[ie];
    return { ie, xi: Math.min(Math.max((x - e.x0) / e.a, 0), 1), eta: Math.min(Math.max((y - e.y0) / e.b, 0), 1) };
  };
  /* en una rejilla, por los intervalos; si el punto cae en una línea de la
     rejilla junto a una celda vacía, vale la vecina */
  if (malla.celda && malla.xs) {
    const i = intervalo(malla.xs, x), j = intervalo(malla.ys, y);
    for (const [di, dj] of [[0, 0], [-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [1, 1], [1, -1], [-1, 1]]) {
      const ie = malla.celda.get((i + di) + ',' + (j + dj));
      if (ie === undefined) continue;
      const e = elementos[ie];
      if (x >= e.x0 - 1e-9 && x <= e.x0 + e.a + 1e-9 && y >= e.y0 - 1e-9 && y <= e.y0 + e.b + 1e-9) return local(ie);
    }
    return null;
  }
  for (let ie = 0; ie < elementos.length; ie++) {
    const e = elementos[ie];
    if (x >= e.x0 - 1e-9 && x <= e.x0 + e.a + 1e-9 && y >= e.y0 - 1e-9 && y <= e.y0 + e.b + 1e-9) {
      return { ie, xi: Math.min(Math.max((x - e.x0) / e.a, 0), 1), eta: Math.min(Math.max((y - e.y0) / e.b, 0), 1) };
    }
  }
  return null;
}

/**
 * Flecha, giros, momentos, cortantes y presión del terreno en un punto local de
 * un elemento, a partir de la solución.
 */
export function esfuerzosEn(malla, sol, ie, xi, eta) {
  const e = malla.elementos[ie];
  const f = forma(xi, eta, e.a, e.b, 3);
  const g = e.n.flatMap(nd => [4 * nd, 4 * nd + 1, 4 * nd + 2, 4 * nd + 3]);
  const val = (vec) => { let s = 0; for (let i = 0; i < 16; i++) s += vec[i] * sol.u[g[i]]; return s; };
  const w = val(f.N), wx = val(f.Nx), wy = val(f.Ny);
  const wxx = val(f.Nxx), wyy = val(f.Nyy), wxy = val(f.Nxy);
  const D = typeof sol.D === 'function' ? sol.D(e, ie) : sol.D, nu = sol.nu;
  const mx = -D * (wxx + nu * wyy), my = -D * (wyy + nu * wxx), mxy = -D * (1 - nu) * wxy;
  /* cortantes: qx = −D·∂(∇²w)/∂x, qy = −D·∂(∇²w)/∂y */
  const qx = -D * (val(f.Nxxx) + val(f.Nxyy)), qy = -D * (val(f.Nyyy) + val(f.Nxxy));
  /* la presión en la parte que apoya: el terreno del elemento va escalado por ella */
  const c1 = sol.c1e[ie], c2 = sol.c2e[ie], fr = e.frac ?? 1;
  return { w, wx, wy, mx, my, mxy, qx, qy, p: fr > 0 ? (c1 * w - c2 * (wxx + wyy)) / fr : 0 };
}
