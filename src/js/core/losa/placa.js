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
    /* GT-12: un pivote que no es positivo o que cae por debajo de 1e-9 veces el término
       diagonal de partida deja la matriz marcada como singular (placa sin sustentación) */
    this.singular = false; this.pivoteMin = Infinity;
    for (let i = 0; i < n; i++) {
      const fi = i * w, d0 = Math.abs(a[fi]);
      for (let k = Math.max(0, i - bw); k < i; k++) {
        const fk = k * w, off = i - k;
        const lik = a[fk + off];
        if (lik === 0) continue;
        const t = lik * a[fk], lim = bw - off, base = fk + off;
        for (let d = 0; d <= lim; d++) a[fi + d] -= t * a[base + d];
      }
      let dii = a[fi];
      const rel = d0 > 0 ? dii / d0 : 0;
      if (rel < this.pivoteMin) this.pivoteMin = rel;
      if (!(rel > 1e-9)) this.singular = true;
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
  /* L·y = b por columnas: cada y_k ya resuelto se resta de las filas que toca,
     recorriendo la fila k guardada, que es memoria seguida */
  resolver(b) {
    const { n, bw, a } = this, w = bw + 1;
    const x = Float64Array.from(b);
    for (let k = 0; k < n; k++) {                      // L·y = b
      const yk = x[k];
      if (yk === 0) continue;
      const fk = k * w, dMax = Math.min(bw, n - 1 - k);
      for (let d = 1; d <= dMax; d++) x[k + d] -= a[fk + d] * yk;
    }
    for (let i = 0; i < n; i++) x[i] /= a[i * w];      // D·z = y
    for (let i = n - 1; i >= 0; i--) {                 // Lᵀ·x = z
      const jMax = Math.min(n - 1, i + bw), fi = i * w;
      let s = x[i];
      for (let j = i + 1; j <= jMax; j++) s -= a[fi + (j - i)] * x[j];
      x[i] = s;
    }
    return x;
  }
  /* Varios segundos miembros a la vez, entrelazados (B[i·m + r]): cada término
     del factor se lee una vez para los m. */
  resolverVarios(B, m) {
    if (m === 8) return this.resolver8(B);
    const { n, bw, a } = this, w = bw + 1;
    const X = Float64Array.from(B);
    for (let k = 0; k < n; k++) {
      const fk = k * w, dMax = Math.min(bw, n - 1 - k), bk = k * m;
      for (let d = 1; d <= dMax; d++) {
        const l = a[fk + d];
        if (l === 0) continue;
        const bd = (k + d) * m;
        for (let r = 0; r < m; r++) X[bd + r] -= l * X[bk + r];
      }
    }
    for (let i = 0; i < n; i++) { const inv = 1 / a[i * w], bi = i * m; for (let r = 0; r < m; r++) X[bi + r] *= inv; }
    for (let i = n - 1; i >= 0; i--) {
      const jMax = Math.min(n - 1, i + bw), fi = i * w, bi = i * m;
      for (let j = i + 1; j <= jMax; j++) {
        const l = a[fi + (j - i)];
        if (l === 0) continue;
        const bj = j * m;
        for (let r = 0; r < m; r++) X[bi + r] -= l * X[bj + r];
      }
    }
    return X;
  }
  /* lo mismo con ocho, desenrollado: los ocho valores de la fila van en variables. Con un
     tramo [ini, fin] de filas, se resuelve solo ahí: las cargas deben caer dentro, y fuera la
     solución se toma nula (para cargas locales cuyo efecto se apaga antes de los extremos) */
  resolver8(B, ini = 0, fin = this.n - 1) {
    const { bw, a } = this, w = bw + 1, n = fin + 1;
    let X;
    if (ini === 0 && fin === this.n - 1) X = Float64Array.from(B);
    else { X = new Float64Array(B.length); X.set(B.subarray(8 * ini, 8 * n), 8 * ini); }
    for (let k = ini; k < n; k++) {
      const bk = 8 * k;
      const x0 = X[bk], x1 = X[bk + 1], x2 = X[bk + 2], x3 = X[bk + 3], x4 = X[bk + 4], x5 = X[bk + 5], x6 = X[bk + 6], x7 = X[bk + 7];
      if (x0 === 0 && x1 === 0 && x2 === 0 && x3 === 0 && x4 === 0 && x5 === 0 && x6 === 0 && x7 === 0) continue;
      const fk = k * w, dMax = Math.min(bw, n - 1 - k);
      for (let d = 1, bd = bk + 8; d <= dMax; d++, bd += 8) {
        const l = a[fk + d];
        if (l === 0) continue;
        X[bd] -= l * x0; X[bd + 1] -= l * x1; X[bd + 2] -= l * x2; X[bd + 3] -= l * x3;
        X[bd + 4] -= l * x4; X[bd + 5] -= l * x5; X[bd + 6] -= l * x6; X[bd + 7] -= l * x7;
      }
    }
    for (let i = ini; i < n; i++) { const inv = 1 / a[i * w], bi = 8 * i; for (let r = 0; r < 8; r++) X[bi + r] *= inv; }
    for (let i = n - 1; i >= ini; i--) {
      const jMax = Math.min(n - 1, i + bw), fi = i * w, bi = 8 * i;
      let s0 = X[bi], s1 = X[bi + 1], s2 = X[bi + 2], s3 = X[bi + 3], s4 = X[bi + 4], s5 = X[bi + 5], s6 = X[bi + 6], s7 = X[bi + 7];
      for (let j = i + 1, bj = bi + 8; j <= jMax; j++, bj += 8) {
        const l = a[fi + (j - i)];
        if (l === 0) continue;
        s0 -= l * X[bj]; s1 -= l * X[bj + 1]; s2 -= l * X[bj + 2]; s3 -= l * X[bj + 3];
        s4 -= l * X[bj + 4]; s5 -= l * X[bj + 5]; s6 -= l * X[bj + 6]; s7 -= l * X[bj + 7];
      }
      X[bi] = s0; X[bi + 1] = s1; X[bi + 2] = s2; X[bi + 3] = s3; X[bi + 4] = s4; X[bi + 5] = s5; X[bi + 6] = s6; X[bi + 7] = s7;
    }
    return X;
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
/**
 * La parte de la placa que no depende de las cargas: el montaje de la rigidez
 * sin el terreno y una memoria de las factorizaciones por zona apoyada. Las
 * tres combinaciones de la losa y cada posición de un vehículo comparten el
 * mismo sistema: si la zona apoyada coincide, la factorización también.
 */
/**
 * GT2-42 · Memoria que pedirá el sistema de la placa antes de montarlo: la matriz en banda
 * (4 grados por nodo) y, como poco, dos copias más (la factorizada y la de otra zona apoyada
 * o del tráfico). Por encima de LIMITE_MEMORIA_LOSA el cálculo se rechaza con un mensaje.
 */
export const LIMITE_MEMORIA_LOSA = 1.5e9;          // bytes
export function memoriaPlaca(malla) {
  let bwN = 0;
  for (const e of malla.elementos) bwN = Math.max(bwN, Math.max(...e.n) - Math.min(...e.n));
  const n = 4 * malla.nodos.length, bw = 4 * bwN + 3;
  return { n, bw, bytes: 3 * 8 * n * (bw + 1) };
}
export function sistemaPlaca(malla, o) {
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
  const bordes = o.borde ? (malla.bordes || []) : [];
  /* C1 y C2 en el centro de cada elemento, por la parte que apoya */
  const c1e = elementos.map(e => C1f(e.x0 + e.a / 2, e.y0 + e.b / 2) * (e.frac ?? 1));
  const c2e = elementos.map(e => C2f(e.x0 + e.a / 2, e.y0 + e.b / 2) * (e.frac ?? 1));
  /* el terreno de fuera de la losa: muelle √(C1·C2) a lo largo del borde, con
     el reparto consistente de una barra de cúbicas (aquí, nodal) */
  const kb = bordes.map(b => Math.sqrt(Math.max(C1f(b.xm, b.ym), 0) * Math.max(C2f(b.xm, b.ym), 0)) * b.L / 2 * (b.f ?? 1));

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
  return { malla, n, bw, nu, D: o.D, gdl, base, bordes, kb, c1e, c2e, memoria: new Map() };
}

/* Clave de una zona apoyada: «todo» si apoya toda la losa. */
function claveContacto(apoyaGP, apoyaB) {
  const fuera = [];
  apoyaGP.forEach((g, ie) => { for (let ip = 0; ip < 16; ip++) if (!g[ip]) fuera.push(ie * 16 + ip); });
  const fueraB = [];
  for (let ib = 0; ib < apoyaB.length; ib++) if (!apoyaB[ib]) fueraB.push(ib);
  return fuera.length || fueraB.length ? fuera.join(',') + '|' + fueraB.join(',') : 'todo';
}

/** La rigidez con el terreno de una zona apoyada, factorizada (de la memoria si ya se hizo). */
export function factorDe(sis, apoyaGP, apoyaB) {
  const clave = claveContacto(apoyaGP, apoyaB);
  if (sis.memoria.has(clave)) return sis.memoria.get(clave);
  const { malla, nu, gdl, c1e, c2e, bordes, kb } = sis;
  const A = sis.base.copia();
  malla.elementos.forEach((e, ie) => {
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
  bordes.forEach((b, ib) => {
    if (!apoyaB[ib] || !(kb[ib] > 0)) return;
    A.add(4 * b.n1, 4 * b.n1, kb[ib]);
    A.add(4 * b.n2, 4 * b.n2, kb[ib]);
  });
  A.factorizar();
  /* como mucho dos en memoria: cada una ocupa lo que la banda entera */
  if (sis.memoria.size >= 2) sis.memoria.delete(sis.memoria.keys().next().value);
  sis.memoria.set(clave, A);
  A.clave = clave;
  return A;
}

/**
 * Vector de cargas: la repartida de cada elemento (q uniforme más qElemento) y
 * las puntuales [{x, y, P}] donde caigan.
 */
export function vectorCargas(malla, o, nu = o.nu ?? 0.2) {
  const { elementos } = malla;
  const F = new Float64Array(4 * malla.nodos.length);
  const q = +o.q || 0;
  const qf = typeof o.qElemento === 'function' ? o.qElemento : null;
  elementos.forEach((e, ie) => {
    const qe = (q + (qf ? qf(e, ie) : 0)) * (e.frac ?? 1);
    if (!qe) return;
    const M = matricesElemento(e.a, e.b, nu);
    for (const p of M.puntos) for (let i = 0; i < 16; i++) F[4 * e.n[i >> 2] + (i & 3)] += qe * p.N[i] * p.dA;
  });
  for (const p of o.puntos || []) sumarPuntual(malla, F, p.x, p.y, p.P);
  return F;
}

/** Suma al vector de cargas F una puntual P en (x, y), con las funciones de forma del elemento. */
export function sumarPuntual(malla, F, x, y, P) {
  const r = localizar(malla, x, y);
  if (!r) return false;
  const e = malla.elementos[r.ie], f = forma(r.xi, r.eta, e.a, e.b);
  for (let i = 0; i < 16; i++) F[4 * e.n[i >> 2] + (i & 3)] += P * f.N[i];
  return true;
}

export function calcularPlaca(malla, o) {
  const { elementos } = malla;
  const nn = malla.nodos.length;
  const nu = o.nu ?? 0.2;
  const sis = o.sistema || sistemaPlaca(malla, o);
  const { bordes, kb, c1e, c2e } = sis;

  /* cargas: uniforme por elemento y puntuales donde caigan */
  const F = vectorCargas(malla, o, nu);

  /* zona apoyada: por punto de Gauss de cada elemento, y por nodo de borde */
  const apoyaGP = elementos.map(() => new Uint8Array(16).fill(1));
  const apoyaB = new Uint8Array(bordes.length).fill(1);

  let u = null, iter = 0, cambio = true, A = null;
  const maxIter = o.maxIter || 60;
  while (cambio && iter < maxIter) {
    iter++;
    A = factorDe(sis, apoyaGP, apoyaB);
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
    reaccionBorde += kb[ib] * (u[4 * b.n1] + u[4 * b.n2]);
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

  /* factor y sistema, para resolver otras cargas con la misma zona apoyada (el
     tráfico); quien guarde el resultado los suelta, que pesan lo que la banda */
  /* GT-12: si la matriz salió singular (losa sin sustentación suficiente), no hay solución */
  const singular = !!(A && A.singular);
  /* GT-07: el error de equilibrio entre la carga y lo que la toma (terreno y pilotes) */
  const errorEquilibrio = Math.abs(reaccion + reaccionBorde + reaccionApoyos - carga) / Math.max(Math.abs(carga), 1e-9);
  return { u, iter, convergido: !cambio && !singular, singular, pivoteMin: A ? A.pivoteMin : null, errorEquilibrio, apoyaGP, apoyaB, c1e, c2e,
           despegue: Atot > 0 ? Asep / Atot : 0, nu, D: o.D, F,
           reaccion: reaccion + reaccionBorde + reaccionApoyos, reaccionBorde, reaccionApoyos, reaccionesApoyo,
           reaccionTerreno: reaccion + reaccionBorde, carga,
           factor: cambio ? null : A, sistema: sis };
}

/* ---------- campos en los nodos y en el centro de los elementos ----------
   Las derivadas de las funciones de forma en las cuatro esquinas y en el
   centro de un elemento solo dependen de su tamaño: se guardan por tamaño y
   cada campo es una suma de 16 productos. */
const ESQUINAS5 = [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]];
const CACHE_PUNTOS = new Map();
function derivadasPuntos(a, b) {
  const clave = a.toFixed(6) + '·' + b.toFixed(6);
  let r = CACHE_PUNTOS.get(clave);
  if (r) return r;
  r = ESQUINAS5.map(([xi, eta]) => {
    const f = forma(xi, eta, a, b, 3);
    const qx = new Float64Array(16), qy = new Float64Array(16);
    for (let i = 0; i < 16; i++) { qx[i] = f.Nxxx[i] + f.Nxyy[i]; qy[i] = f.Nyyy[i] + f.Nxxy[i]; }
    return { N: f.N, Nxx: f.Nxx, Nyy: f.Nyy, Nxy: f.Nxy, qx, qy };
  });
  CACHE_PUNTOS.set(clave, r);
  return r;
}

/**
 * Flecha, momentos, cortantes y presión del terreno en los nodos (promedio de
 * los elementos que concurren) y en el centro de cada elemento; lo mismo que
 * esfuerzosEn punto a punto, pero de una vez.
 * @param {object} sol  {u, D, nu, c1e, c2e, apoyaGP?}: sin apoyaGP no se anula la presión donde despega
 * @param {number[]} [solo]  solo estos elementos (fuera, los campos quedan a cero)
 */
export function camposPlaca(malla, sol, solo = null) {
  const nn = malla.nodos.length, ne = malla.elementos.length;
  const claves = ['w', 'mx', 'my', 'mxy', 'p', 'qx', 'qy'];
  const nodo = Object.fromEntries(claves.map(k => [k, new Float64Array(nn)]));
  const centro = Object.fromEntries(claves.map(k => [k, new Float64Array(ne)]));
  const cuenta = new Float64Array(nn);
  const u = sol.u, nu = sol.nu, Df = typeof sol.D === 'function' ? sol.D : null;
  const v = new Float64Array(16);
  /* las derivadas de cada elemento, guardadas con la malla */
  if (!malla._der) Object.defineProperty(malla, '_der', { value: malla.elementos.map(e => derivadasPuntos(e.a, e.b)), enumerable: false });
  const DER = malla._der;
  const lista = solo || malla.elementos.map((e, ie) => ie);
  for (const ie of lista) {
    const e = malla.elementos[ie], P = DER[ie];
    for (let k = 0; k < 4; k++) { const b = 4 * e.n[k]; v[4 * k] = u[b]; v[4 * k + 1] = u[b + 1]; v[4 * k + 2] = u[b + 2]; v[4 * k + 3] = u[b + 3]; }
    const D = Df ? Df(e, ie) : sol.D, c1 = sol.c1e[ie], c2 = sol.c2e[ie], fr = e.frac ?? 1;
    for (let k = 0; k < 5; k++) {
      const f = P[k];
      let w = 0, wxx = 0, wyy = 0, wxy = 0, tx = 0, ty = 0;
      for (let i = 0; i < 16; i++) {
        const vi = v[i];
        w += f.N[i] * vi; wxx += f.Nxx[i] * vi; wyy += f.Nyy[i] * vi; wxy += f.Nxy[i] * vi; tx += f.qx[i] * vi; ty += f.qy[i] * vi;
      }
      const mx = -D * (wxx + nu * wyy), my = -D * (wyy + nu * wxx), mxy = -D * (1 - nu) * wxy;
      const p = fr > 0 ? (c1 * w - c2 * (wxx + wyy)) / fr : 0;
      if (k < 4) {
        const nd = e.n[k];
        nodo.w[nd] += w; nodo.mx[nd] += mx; nodo.my[nd] += my; nodo.mxy[nd] += mxy;
        nodo.p[nd] += p; nodo.qx[nd] += -D * tx; nodo.qy[nd] += -D * ty;
        cuenta[nd]++;
      } else {
        centro.w[ie] = w; centro.mx[ie] = mx; centro.my[ie] = my; centro.mxy[ie] = mxy;
        centro.p[ie] = p; centro.qx[ie] = -D * tx; centro.qy[ie] = -D * ty;
      }
    }
  }
  for (let i = 0; i < nn; i++) { const c = cuenta[i]; if (c > 1) claves.forEach(k => { nodo[k][i] /= c; }); }
  /* donde la losa se ha despegado no hay presión */
  if (sol.apoyaGP) {
    for (let i = 0; i < nn; i++) if (nodo.w[i] <= 0) nodo.p[i] = 0;
    for (let ie = 0; ie < ne; ie++) if (centro.w[ie] <= 0) centro.p[ie] = 0;
  }
  return { nodo, centro };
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
