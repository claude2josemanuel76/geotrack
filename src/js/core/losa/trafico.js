/* ============================================================
   HINCA Suite · Losas · Tráfico rodado
   ------------------------------------------------------------
   Los vehículos se mueven: el programa los coloca en las
   posiciones que importan y se queda con lo peor de cada punto
   de la losa (la envolvente), sin que el usuario tenga que
   adivinar dónde.

   1 · Dónde cabe cada vehículo. En una rejilla fina de la planta
       se marcan las posiciones de su centro en las que todas sus
       huellas pisan losa (a la distancia al borde pedida, dentro
       de las zonas de circulación si las hay) y su gálibo no
       choca con pilares ni muros; en x y en y, y en los dos
       sentidos si el vehículo no es igual por delante y por
       detrás.
   2 · Qué posiciones se calculan. Una lejos de bordes, huecos,
       zonas de canto, pilotes y muros rígidos (la «interior»), y
       las que el terreno o la losa distinguen: una malla de
       posiciones, más tupida junto a los bordes del espacio
       libre (pegadas al borde de la losa, a los huecos, a los
       pilares), y las pésimas para el punzonamiento de cada
       rueda y de cada pilar.
   3 · Cómo se calcula. La losa es lineal con la zona apoyada de
       la combinación sin tráfico: cada posición es un vector de
       cargas que se resuelve con la misma factorización (ocho a
       la vez) y se suma a la combinación. Las huellas se reparten
       a 45° por el pavimento y hasta el plano medio de la losa
       (UNE-EN 1991-2, 4.3.6).
   4 · Envolvente. En cada nodo, el peor de los momentos de
       Wood-Armer (ELU y casi permanente) y de la presión sobre el
       terreno (característica); en cada elemento, el peor
       cortante. Entre dos posiciones calculadas el vehículo se
       traslada con su campo, y la solución interior se traslada a
       todo el espacio libre: la envolvente queda continua.
   ============================================================ */
import { dentroDeLosa, cajaLosa, intervalo } from './malla.js';
import { camposPlaca, sumarPuntual, factorDe, localizar } from './placa.js';
import { punzonamiento } from './armado.js';
import { normalizarVehiculo, orientaciones, cargaTotal } from './vehiculos.js';

const INF = 1e20;

/* ---------- Wood-Armer sin crear objetos (el mismo de armado.js) ---------- */
export function wa4(mx, my, mxy, o) {
  const a = Math.abs(mxy);
  let xb = mx + a, yb = my + a;
  if (xb < 0 && yb < 0) { xb = 0; yb = 0; }
  else if (xb < 0) { xb = 0; yb = Math.abs(mx) > 1e-12 ? my + Math.abs(mxy * mxy / mx) : my + a; }
  else if (yb < 0) { yb = 0; xb = Math.abs(my) > 1e-12 ? mx + Math.abs(mxy * mxy / my) : mx + a; }
  let xt = mx - a, yt = my - a;
  if (xt > 0 && yt > 0) { xt = 0; yt = 0; }
  else if (xt > 0) { xt = 0; yt = Math.abs(mx) > 1e-12 ? my - Math.abs(mxy * mxy / mx) : my - a; }
  else if (yt > 0) { yt = 0; xt = Math.abs(my) > 1e-12 ? mx - Math.abs(mxy * mxy / my) : mx - a; }
  o[0] = Math.max(xb, 0); o[1] = Math.max(yb, 0); o[2] = Math.min(xt, 0); o[3] = Math.min(yt, 0);
}

/* ---------- distancia euclídea en una rejilla (Felzenszwalb y Huttenlocher) ---------- */
function dt1d(f, n, d, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}
/** Distancia (en celdas) de cada celda a la fuente más cercana (fuente = 1). */
function distancia(fuente, nx, ny) {
  const D = new Float64Array(nx * ny);
  const m = Math.max(nx, ny), f = new Float64Array(m), d = new Float64Array(m), v = new Int32Array(m), z = new Float64Array(m + 1);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) f[i] = fuente[j * nx + i] ? 0 : INF;
    dt1d(f, nx, d, v, z);
    for (let i = 0; i < nx; i++) D[j * nx + i] = d[i];
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) f[j] = D[j * nx + i];
    dt1d(f, ny, d, v, z);
    for (let j = 0; j < ny; j++) D[j * nx + i] = Math.sqrt(d[j]);
  }
  return D;
}

/* ---------- la rejilla de celdas de la planta ---------- */
function raster(caja, c) {
  const x0 = caja.x0 - c, y0 = caja.y0 - c;
  const nx = Math.ceil((caja.x1 - caja.x0) / c) + 2, ny = Math.ceil((caja.y1 - caja.y0) / c) + 2;
  return { x0, y0, c, nx, ny, xc: i => x0 + (i + 0.5) * c, yc: j => y0 + (j + 0.5) * c,
           celda: (x, y) => [Math.floor((x - x0) / c), Math.floor((y - y0) / c)] };
}
function sumasPrefijas(mask, nx, ny) {
  const S = new Int32Array((nx + 1) * (ny + 1)), w = nx + 1;
  for (let j = 0; j < ny; j++) {
    let fila = 0;
    for (let i = 0; i < nx; i++) { fila += mask[j * nx + i]; S[(j + 1) * w + i + 1] = S[j * w + i + 1] + fila; }
  }
  return S;
}
function contar(S, nx, ny, i0, j0, i1, j1) {
  if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 > nx - 1) i1 = nx - 1; if (j1 > ny - 1) j1 = ny - 1;
  if (i1 < i0 || j1 < j0) return 0;
  const w = nx + 1;
  return S[(j1 + 1) * w + i1 + 1] - S[j0 * w + i1 + 1] - S[(j1 + 1) * w + i0] + S[j0 * w + i0];
}
/* celdas cuyo centro cae en [a − s/2, a + s/2], relativas a la del centro del vehículo */
function tramoCeldas(a, s, c) {
  let k0 = Math.ceil((a - s / 2) / c - 1e-9), k1 = Math.floor((a + s / 2) / c + 1e-9);
  if (k1 < k0) { k0 = k1 = Math.round(a / c); }
  return [k0, k1];
}

/* ---------- la malla como rejilla: nodo y elemento más cercanos ---------- */
function rejillaMalla(malla) {
  const { xs, ys } = malla, nx = xs.length, ny = ys.length;
  const nodoEn = new Int32Array(nx * ny).fill(-1);
  malla.nodos.forEach((nd, k) => { nodoEn[nd.i * ny + nd.j] = k; });
  const elemEn = new Int32Array((nx - 1) * (ny - 1)).fill(-1);
  malla.elementos.forEach((e, ie) => { elemEn[e.i * (ny - 1) + e.j] = ie; });
  const cerca = (L, v) => { const i = intervalo(L, v); return i + 1 < L.length && Math.abs(L[i + 1] - v) < Math.abs(v - L[i]) ? i + 1 : i; };
  /* índices de la rejilla con a ≤ L ≤ b */
  const desde = (L, a) => { let lo = 0, hi = L.length; while (lo < hi) { const mi = (lo + hi) >> 1; if (L[mi] < a) lo = mi + 1; else hi = mi; } return lo; };
  const hasta = (L, b) => { let lo = 0, hi = L.length; while (lo < hi) { const mi = (lo + hi) >> 1; if (L[mi] <= b) lo = mi + 1; else hi = mi; } return lo - 1; };
  return {
    nodo: (x, y) => {
      if (x < xs[0] - 1e-9 || x > xs[nx - 1] + 1e-9 || y < ys[0] - 1e-9 || y > ys[ny - 1] + 1e-9) return -1;
      return nodoEn[cerca(xs, x) * ny + cerca(ys, y)];
    },
    elemento: (x, y) => {
      if (x < xs[0] || x > xs[nx - 1] || y < ys[0] || y > ys[ny - 1]) return -1;
      return elemEn[intervalo(xs, x) * (ny - 1) + intervalo(ys, y)];
    },
    /* nodos dentro de la caja [x0, x1] × [y0, y1] */
    nodosEn(x0, x1, y0, y1, f) {
      const i0 = desde(xs, x0), i1 = hasta(xs, x1), j0 = desde(ys, y0), j1 = hasta(ys, y1);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = nodoEn[i * ny + j]; if (k >= 0) f(k); }
    },
    elementosEn(x0, x1, y0, y1, f) {
      const i0 = Math.max(desde(xs, x0) - 1, 0), i1 = Math.min(hasta(xs, x1), nx - 2);
      const j0 = Math.max(desde(ys, y0) - 1, 0), j1 = Math.min(hasta(ys, y1), ny - 2);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = elemEn[i * (ny - 1) + j]; if (k >= 0) f(k); }
    },
  };
}

/* distancia de un punto a un rectángulo (0 dentro) */
const aRect = (x, y, cx, cy, sx, sy) => Math.hypot(Math.max(Math.abs(x - cx) - sx / 2, 0), Math.max(Math.abs(y - cy) - sy / 2, 0));

/* las ocho direcciones en que se buscan los momentos extremos de una solución */
const DIRS_M = [[1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1], [-1, 0, 1], [-1, 0, -1], [0, -1, 1], [0, -1, -1],
                [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const DIRS_Q = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Envolvente del tráfico sobre la losa.
 * @param {object} ctx  {m, g, malla, mat, EX, C, Del, h, cantoEn, dMedio, pilotes, esquinas}
 * @returns {object|null}  null si no hay tráfico que comprobar
 */
export function envolventeTrafico(ctx) {
  const { m, g, malla, mat, EX, C, Del } = ctx;
  const tr = m.trafico || {};
  if (!tr.activo) return null;
  const vehs = (tr.vehiculos || []).map(v => normalizarVehiculo(v, v.origen)).filter(Boolean);
  if (!vehs.length) return null;
  const t0 = Date.now();
  const nn = malla.nodos.length, ne = malla.elementos.length;
  const nodos = malla.nodos, elems = malla.elementos;
  const xcE = Float64Array.from(elems, e => e.x0 + e.a / 2), ycE = Float64Array.from(elems, e => e.y0 + e.b / 2);
  const avisos = [];
  const gQ = EX.gQ;
  const malla0 = Math.max(+g.malla || 0.5, 0.1);
  const pav = Math.max(+tr.pavimento || 0, 0), margen = Math.max(+tr.margen || 0, 0);
  const R = rejillaMalla(malla);
  /* los nodos van numerados a lo largo de la dirección larga: una ventana de esa coordenada es un
     tramo seguido de filas del sistema, que es lo que se resuelve para cada bloque de posiciones */
  const porCol = malla.xs.length >= malla.ys.length;
  const aN = Float64Array.from(nodos, nd => (porCol ? nd.x : nd.y));
  const primero = a => { let lo = 0, hi = nn; while (lo < hi) { const mi = (lo + hi) >> 1; if (aN[mi] < a) lo = mi + 1; else hi = mi; } return lo; };
  const ultimo = a => { let lo = 0, hi = nn; while (lo < hi) { const mi = (lo + hi) >> 1; if (aN[mi] <= a) lo = mi + 1; else hi = mi; } return lo - 1; };
  const ventanaDe = (a0, a1) => {
    const k0 = Math.max(primero(a0), 0), k1 = Math.min(ultimo(a1), nn - 1);
    if (k1 - k0 > 0.85 * nn) return null;
    const solo = [];
    elems.forEach((e, ie) => { if (Math.min(...e.n) >= k0 && Math.max(...e.n) <= k1) solo.push(ie); });
    return { ini: 4 * k0, fin: 4 * k1 + 3, solo };
  };
  const Dfun = (e, ie) => Del[ie];

  /* las factorizaciones de las combinaciones (la misma si la zona apoyada coincide) */
  const factor = sol => sol.factor || factorDe(sol.sistema, sol.apoyaGP, sol.apoyaB);
  const fE = factor(C.ELU.sol), fK = factor(C.CAR.sol), fQ = factor(C.CP.sol);
  const factores = [...new Set([fE, fK, fQ])];
  const solBase = C.ELU.sol;
  const camposDe = (u, solo) => camposPlaca(malla, { u, D: Dfun, nu: mat.nu, c1e: solBase.c1e, c2e: solBase.c2e }, solo);
  /* resuelve varios vectores de carga con cada factorización: [{E, K, Q} campos] y u de ELU; de ocho
     en ocho (con ceros si faltan), en la ventana si la hay */
  const resolver = (Fs, ventana = null) => {
    const nb = Fs.length, n = Fs[0].length;
    const por = new Map();
    for (const f of factores) {
      let us;
      if (nb === 1 && !ventana) us = [f.resolver(Fs[0])];
      else {
        const B = new Float64Array(n * 8);
        for (let r = 0; r < nb; r++) { const F = Fs[r]; for (let i = 0; i < n; i++) B[i * 8 + r] = F[i]; }
        const X = ventana ? f.resolver8(B, ventana.ini, ventana.fin) : f.resolver8(B);
        us = [];
        for (let r = 0; r < nb; r++) {
          const u = new Float64Array(n);
          for (let i = 0; i < n; i++) u[i] = X[i * 8 + r];
          us.push(u);
        }
      }
      por.set(f, us.map(u => ({ u, campos: camposDe(u, ventana ? ventana.solo : null) })));
    }
    return Fs.map((_, r) => ({ uE: por.get(fE)[r].u, E: por.get(fE)[r].campos, K: por.get(fK)[r].campos, Q: por.get(fQ)[r].campos }));
  };

  /* ---------- la planta en celdas: losa, sitio para las huellas, obstáculos y rasgos ---------- */
  const caja = cajaLosa(g);
  let c = Math.min(Math.max(malla0 / 3, 0.08), 0.25);
  while (((caja.x1 - caja.x0) / c + 2) * ((caja.y1 - caja.y0) / c + 2) > 6e5) c *= 1.25;
  const RS = raster(caja, c), { nx, ny } = RS, NC = nx * ny;
  const losa = new Uint8Array(NC);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) losa[j * nx + i] = dentroDeLosa(g, RS.xc(i), RS.yc(j)) ? 1 : 0;
  const noLosa = losa.map(v => 1 - v);
  const dBorde = distancia(noLosa, nx, ny);                          // celdas hasta lo que no es losa
  const zonas = (tr.zonas || []).filter(z => +z.bx > 0 && +z.by > 0)
    .map(z => ({ x0: +z.x - +z.bx / 2, x1: +z.x + +z.bx / 2, y0: +z.y - +z.by / 2, y1: +z.y + +z.by / 2 }));
  const enZona = (x, y) => !zonas.length || zonas.some(z => x >= z.x0 - 1e-9 && x <= z.x1 + 1e-9 && y >= z.y0 - 1e-9 && y <= z.y1 + 1e-9);
  const noPermitido = new Uint8Array(NC);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const ok = losa[k] && dBorde[k] * c - c / 2 >= margen - 1e-9 && enZona(RS.xc(i), RS.yc(j));
    noPermitido[k] = ok ? 0 : 1;
  }
  const SnoP = sumasPrefijas(noPermitido, nx, ny);
  /* pilares y muros: el gálibo no los pisa */
  const obst = new Uint8Array(NC);
  const marcaRect = (xa, xb, ya, yb, mask) => {
    const [i0, j0] = RS.celda(xa, ya), [i1, j1] = RS.celda(xb, yb);
    for (let j = Math.max(j0, 0); j <= Math.min(j1, ny - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, nx - 1); i++) mask[j * nx + i] = 1;
  };
  const marcaLinea = (l, r, mask) => {
    const xa = Math.min(l.x0, l.x1) - r, xb = Math.max(l.x0, l.x1) + r, ya = Math.min(l.y0, l.y1) - r, yb = Math.max(l.y0, l.y1) + r;
    const [i0, j0] = RS.celda(xa, ya), [i1, j1] = RS.celda(xb, yb);
    const dx = l.x1 - l.x0, dy = l.y1 - l.y0, L2 = dx * dx + dy * dy;
    for (let j = Math.max(j0, 0); j <= Math.min(j1, ny - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, nx - 1); i++) {
      const x = RS.xc(i), y = RS.yc(j);
      const t = L2 > 0 ? Math.min(Math.max(((x - l.x0) * dx + (y - l.y0) * dy) / L2, 0), 1) : 0;
      if (Math.hypot(x - l.x0 - t * dx, y - l.y0 - t * dy) <= r + c / 2) mask[j * nx + i] = 1;
    }
  };
  (m.cargas.pilares || []).forEach(p => marcaRect(+p.x - +p.bx / 2, +p.x + +p.bx / 2, +p.y - +p.by / 2, +p.y + +p.by / 2, obst));
  (m.cargas.lineas || []).forEach(l => marcaLinea({ x0: +l.x0, y0: +l.y0, x1: +l.x1, y1: +l.y1 }, Math.max(+l.t || 0, 0.2) / 2, obst));
  const Sobs = sumasPrefijas(obst, nx, ny);
  /* rasgos que cambian la respuesta de la losa: bordes, huecos, zonas de canto, pilotes y muros rígidos */
  const rasgo = new Uint8Array(NC);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    if (!losa[k]) continue;
    if (!losa[k - 1] || !losa[k + 1] || !losa[k - nx] || !losa[k + nx]) rasgo[k] = 1;
  }
  (g.zonas || []).forEach(z => {
    const x0 = Math.min(+z.x0, +z.x1), x1 = Math.max(+z.x0, +z.x1), y0 = Math.min(+z.y0, +z.y1), y1 = Math.max(+z.y0, +z.y1);
    [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].forEach(([a, b, cc, d]) => marcaLinea({ x0: a, y0: b, x1: cc, y1: d }, 0, rasgo));
  });
  (ctx.pilotes || []).forEach(p => marcaRect(p.x - p.D / 2, p.x + p.D / 2, p.y - p.D / 2, p.y + p.D / 2, rasgo));
  (m.cargas.lineas || []).filter(l => +l.hw > 0 && +l.t > 0).forEach(l => marcaLinea({ x0: +l.x0, y0: +l.y0, x1: +l.x1, y1: +l.y1 }, +l.t / 2, rasgo));
  const dRasgo = distancia(rasgo, nx, ny);                            // celdas
  const rasgoInt = new Uint8Array(NC);
  (g.zonas || []).forEach(z => {
    const x0 = Math.min(+z.x0, +z.x1), x1 = Math.max(+z.x0, +z.x1), y0 = Math.min(+z.y0, +z.y1), y1 = Math.max(+z.y0, +z.y1);
    [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].forEach(([a, b, cc, d]) => marcaLinea({ x0: a, y0: b, x1: cc, y1: d }, 0, rasgoInt));
  });
  (ctx.pilotes || []).forEach(p => marcaRect(p.x - p.D / 2, p.x + p.D / 2, p.y - p.D / 2, p.y + p.D / 2, rasgoInt));
  (m.cargas.lineas || []).filter(l => +l.hw > 0 && +l.t > 0).forEach(l => marcaLinea({ x0: +l.x0, y0: +l.y0, x1: +l.x1, y1: +l.y1 }, +l.t / 2, rasgoInt));
  const dInterior = rasgoInt.some(v => v) ? distancia(rasgoInt, nx, ny) : new Float64Array(NC).fill(INF);
  const enCelda = (x, y) => { const [i, j] = RS.celda(x, y); return i >= 0 && j >= 0 && i < nx && j < ny ? j * nx + i : -1; };
  /* distancia de cada nodo y de cada elemento a los rasgos, para trasladar el efecto de un vehículo
     solo entre puntos parecidos: lejos de todo, o a la misma distancia de un borde (en paralelo a él) */
  const dRN = Float64Array.from(nodos, nd => { const k = enCelda(nd.x, nd.y); return k < 0 ? 0 : dRasgo[k] * c; });
  const dRE = Float64Array.from(elems, (e, ie) => { const k = enCelda(xcE[ie], ycE[ie]); return k < 0 ? 0 : dRasgo[k] * c; });

  /* ---------- la carga repartida del tráfico, por unidad, en las zonas de circulación ---------- */
  const qZona = new Float64Array(ne);
  let Azona = 0, AxZ = 0, AyZ = 0;
  elems.forEach((e, ie) => {
    let f = 0;
    if (!zonas.length) f = 1;
    else zonas.forEach(z => {
      const ox = Math.max(0, Math.min(e.x0 + e.a, z.x1) - Math.max(e.x0, z.x0)), oy = Math.max(0, Math.min(e.y0 + e.b, z.y1) - Math.max(e.y0, z.y0));
      f += ox * oy / (e.a * e.b);
    });
    qZona[ie] = Math.min(f, 1);
    const ae = e.a * e.b * (e.frac ?? 1) * qZona[ie];
    Azona += ae; AxZ += ae * xcE[ie]; AyZ += ae * ycE[ie];
  });
  let Uz = null;
  if (vehs.some(v => v.q > 0)) {
    const F = new Float64Array(4 * nn);
    elems.forEach((e, ie) => {
      if (!qZona[ie]) return;
      const sub = 4, w = qZona[ie] * e.a * e.b * (e.frac ?? 1) / (sub * sub);
      for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) sumarPuntual(malla, F, e.x0 + (a + 0.5) * e.a / sub, e.y0 + (b + 0.5) * e.b / sub, w);
    });
    Uz = resolver([F])[0];
  }

  /* ---------- envolventes, que empiezan con la losa sin tráfico ---------- */
  const E0 = C.ELU.campos.nodo, Q0 = C.CP.campos.nodo, K0 = C.CAR.campos.nodo, Ec0 = C.ELU.campos.centro;
  const env = { E: [0, 1, 2, 3].map(() => new Float64Array(nn)), Q: [0, 1, 2, 3].map(() => new Float64Array(nn)),
                p: Float64Array.from(K0.p), v: new Float64Array(ne) };
  const tmp = new Float64Array(4);
  for (let j = 0; j < nn; j++) {
    wa4(E0.mx[j], E0.my[j], E0.mxy[j], tmp); for (let r = 0; r < 4; r++) env.E[r][j] = tmp[r];
    wa4(Q0.mx[j], Q0.my[j], Q0.mxy[j], tmp); for (let r = 0; r < 4; r++) env.Q[r][j] = tmp[r];
  }
  const pil = ctx.pilotes || [];
  /* GT2-34: las dos reacciones extremas de cada pilote; la mínima, para ver si alguno tira */
  const pilotes = { Rcar: pil.map(p => C.CAR.sol.reaccionesApoyo[p.ap]), Relu: pil.map(p => C.ELU.sol.reaccionesApoyo[p.ap]),
                    RcarMin: pil.map(p => C.CAR.sol.reaccionesApoyo[p.ap]), ReluMin: pil.map(p => C.ELU.sol.reaccionesApoyo[p.ap]) };
  const kPil = pil.map(p => p.K * 1000);

  const lc = sub => { const D = mat.H.Ecm * 1000 * ctx.h ** 3 / (12 * (1 - mat.nu ** 2)); return sub > 0 ? Math.pow(D / sub, 0.25) : 3; };
  const Lc = lc(solBase.c1e.reduce((a, b, i) => a + b / (elems[i].frac || 1), 0) / Math.max(ne, 1));
  const Dlejos = Math.max(Lc, 1), tolT = Math.max(c, 0.1);
  /* junto a las esquinas singulares (entrantes, de huecos y de zonas de canto) el campo tiene picos que no se trasladan */
  const rEsq = Math.max(ctx.h, malla0) + 1e-6, esq = ctx.esquinas || [];
  const enEsquina = (x, y) => esq.some(s => Math.hypot(x - s.x, y - s.y) < rEsq);
  const fijoN = Uint8Array.from(nodos, nd => (enEsquina(nd.x, nd.y) ? 1 : 0));
  const fijoE = Uint8Array.from(elems, (e, ie) => (enEsquina(xcE[ie], ycE[ie]) ? 1 : 0));
  const parecidos = (dt, ds) => (dt >= Dlejos && ds >= Dlejos) || Math.abs(dt - ds) <= 0.3 * Math.min(dt, ds) + tolT;
  const salida = { vehiculos: [], env, pilotes, casos: [], reps: [], despegues: [], avisos, zonas, Azona, qZona, xgZona: Azona > 0 ? AxZ / Azona : 0,
                   ygZona: Azona > 0 ? AyZ / Azona : 0, lc: Lc };

  vehs.forEach((v, vi) => {
    const phi = Math.max(v.phi || 1, 1), psi2 = Math.max(v.psi2 || 0, 0), q = Math.max(v.q || 0, 0);
    /* la combinación sin el vehículo, con su repartida */
    const conQ = (B, U, f) => (q > 0 && U ? Object.fromEntries(Object.keys(B).map(k => [k, B[k].map((x, i) => x + f * q * U[k][i])])) : B);
    const Eb = conQ(E0, Uz && Uz.E.nodo, gQ), Qb = conQ(Q0, Uz && Uz.Q.nodo, psi2), Kb = conQ(K0, Uz && Uz.K.nodo, 1);
    const Ebc = conQ({ qx: Ec0.qx, qy: Ec0.qy }, Uz && { qx: Uz.E.centro.qx, qy: Uz.E.centro.qy }, gQ);
    if (q > 0) for (let j = 0; j < nn; j++) {
      wa4(Eb.mx[j], Eb.my[j], Eb.mxy[j], tmp); if (tmp[0] > env.E[0][j]) env.E[0][j] = tmp[0]; if (tmp[1] > env.E[1][j]) env.E[1][j] = tmp[1];
      if (tmp[2] < env.E[2][j]) env.E[2][j] = tmp[2]; if (tmp[3] < env.E[3][j]) env.E[3][j] = tmp[3];
      wa4(Qb.mx[j], Qb.my[j], Qb.mxy[j], tmp); if (tmp[0] > env.Q[0][j]) env.Q[0][j] = tmp[0]; if (tmp[1] > env.Q[1][j]) env.Q[1][j] = tmp[1];
      if (tmp[2] < env.Q[2][j]) env.Q[2][j] = tmp[2]; if (tmp[3] < env.Q[3][j]) env.Q[3][j] = tmp[3];
      const p = Kb.w[j] > 0 ? Kb.p[j] : 0; if (p > env.p[j]) env.p[j] = p;
    }
    if (q > 0 && Uz) pil.forEach((p, i) => {
      const rc = C.CAR.sol.reaccionesApoyo[p.ap] + q * kPil[i] * Uz.K.nodo.w[p.nodo];
      const re = C.ELU.sol.reaccionesApoyo[p.ap] + gQ * q * kPil[i] * Uz.E.nodo.w[p.nodo];
      pilotes.Rcar[i] = Math.max(pilotes.Rcar[i], rc); pilotes.RcarMin[i] = Math.min(pilotes.RcarMin[i], rc);
      pilotes.Relu[i] = Math.max(pilotes.Relu[i], re); pilotes.ReluMin[i] = Math.min(pilotes.ReluMin[i], re);
    });

    /* actualización de un nodo j con el campo unitario U en el nodo k */
    let U = null, maxAbajo = 0, maxArriba = 0, maxP = 0, despega = false;
    const nodoAct = (j, k) => {
      const UE = U.E.nodo, UQ = U.Q.nodo, UK = U.K.nodo;
      wa4(Eb.mx[j] + gQ * UE.mx[k], Eb.my[j] + gQ * UE.my[k], Eb.mxy[j] + gQ * UE.mxy[k], tmp);
      const EE = env.E;
      if (tmp[0] > EE[0][j]) EE[0][j] = tmp[0]; if (tmp[1] > EE[1][j]) EE[1][j] = tmp[1];
      if (tmp[2] < EE[2][j]) EE[2][j] = tmp[2]; if (tmp[3] < EE[3][j]) EE[3][j] = tmp[3];
      if (tmp[0] > maxAbajo) maxAbajo = tmp[0]; if (tmp[1] > maxAbajo) maxAbajo = tmp[1];
      if (-tmp[2] > maxArriba) maxArriba = -tmp[2]; if (-tmp[3] > maxArriba) maxArriba = -tmp[3];
      if (psi2 > 0) {
        wa4(Qb.mx[j] + psi2 * UQ.mx[k], Qb.my[j] + psi2 * UQ.my[k], Qb.mxy[j] + psi2 * UQ.mxy[k], tmp);
        const QQ = env.Q;
        if (tmp[0] > QQ[0][j]) QQ[0][j] = tmp[0]; if (tmp[1] > QQ[1][j]) QQ[1][j] = tmp[1];
        if (tmp[2] < QQ[2][j]) QQ[2][j] = tmp[2]; if (tmp[3] < QQ[3][j]) QQ[3][j] = tmp[3];
      }
      const w = Kb.w[j] + UK.w[k];
      const p = w > 0 ? Kb.p[j] + UK.p[k] : 0;
      if (p > env.p[j]) env.p[j] = p;
      if (p > maxP) maxP = p;
    };
    const elemAct = (e, k) => {
      const Uc = U.E.centro;
      const vt = Math.max(Math.abs(Ebc.qx[e] + gQ * Uc.qx[k]), Math.abs(Ebc.qy[e] + gQ * Uc.qy[k]));
      if (vt > env.v[e]) env.v[e] = vt;
    };

    const infoV = { indice: vi, nombre: v.nombre, id: v.id, fuente: v.fuente, phi, psi2, q, total: cargaTotal(v) * phi,
                    orientaciones: [], posiciones: 0, posibles: 0, paso: 0, criticas: {}, sinSitio: false };
    salida.vehiculos.push(infoV);
    const oris = orientaciones(v, tr.direccion || 'ambas');
    let hayAlguna = false;

    oris.forEach((o, oi) => {
      /* --- dónde cabe: centro en cada celda --- */
      const offs = o.huellas.map(hh => ({ ...hh, ci: tramoCeldas(hh.dx, hh.sx, c), cj: tramoCeldas(hh.dy, hh.sy, c) }));
      const gi = tramoCeldas(0, o.gx, c), gj = tramoCeldas(0, o.gy, c);
      const F = new Uint8Array(NC);
      let nF = 0;
      for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        let ok = contar(Sobs, nx, ny, i + gi[0], j + gj[0], i + gi[1], j + gj[1]) === 0;
        for (let h = 0; ok && h < offs.length; h++) {
          const f = offs[h];
          /* una huella que se sale de la rejilla no pisa losa */
          if (i + f.ci[0] < 0 || j + f.cj[0] < 0 || i + f.ci[1] > nx - 1 || j + f.cj[1] > ny - 1) ok = false;
          else if (contar(SnoP, nx, ny, i + f.ci[0], j + f.cj[0], i + f.ci[1], j + f.cj[1]) > 0) ok = false;
        }
        if (ok) { F[j * nx + i] = 1; nF++; }
      }
      infoV.posibles += nF;
      if (!nF) return;
      hayAlguna = true;
      const huellasEn = (ci, cj) => {
        const x = RS.xc(ci), y = RS.yc(cj);
        return o.huellas.map(hh => ({ x: x + hh.dx, y: y + hh.dy, sx: hh.sx, sy: hh.sy, P: hh.P }));
      };
      const semiDiag = Math.hypot(o.gx, o.gy) / 2;

      /* --- la posición interior: la más lejana a bordes, huecos, zonas de canto, pilotes y muros --- */
      let kStar = -1;
      for (let k = 0; k < NC; k++) if (F[k] && (kStar < 0 || dRasgo[k] > dRasgo[kStar])) kStar = k;
      const pos = k => ({ k, ci: k % nx, cj: Math.floor(k / nx), x: RS.xc(k % nx), y: RS.yc(Math.floor(k / nx)) });

      /* --- vector de cargas de una posición: cada huella repartida a 45° hasta el plano medio --- */
      const vectorDe = P0 => {
        const Fv = new Float64Array(4 * nn);
        let total = 0, Mx = 0, My = 0;
        for (const hh of huellasEn(P0.ci, P0.cj)) {
          const hl = ctx.cantoEn(hh.x, hh.y);
          const ex = hh.sx + 2 * pav + hl, ey = hh.sy + 2 * pav + hl;
          const nxs = Math.min(Math.max(Math.ceil(ex / (0.6 * malla0)), 2), 4), nys = Math.min(Math.max(Math.ceil(ey / (0.6 * malla0)), 2), 4);
          const pts = [];
          for (let a = 0; a < nxs; a++) for (let b = 0; b < nys; b++) {
            const x = hh.x - ex / 2 + (a + 0.5) * ex / nxs, y = hh.y - ey / 2 + (b + 0.5) * ey / nys;
            if (dentroDeLosa(g, x, y)) pts.push([x, y]);
          }
          if (!pts.length) pts.push([hh.x, hh.y]);
          const Pp = phi * hh.P / pts.length;
          pts.forEach(([x, y]) => sumarPuntual(malla, Fv, x, y, Pp));
          total += phi * hh.P; Mx += phi * hh.P * hh.x; My += phi * hh.P * hh.y;
        }
        return { Fv, total, Mx, My };
      };

      /* --- soporte de un campo unitario: nodos y elementos donde se nota --- */
      const soporte = Ux => {
        const N = Ux.E.nodo;
        let mM = 0, pM = 0;
        for (let j = 0; j < nn; j++) { const a = Math.abs(N.mx[j]) + Math.abs(N.my[j]) + Math.abs(N.mxy[j]); if (a > mM) mM = a; if (Math.abs(Ux.K.nodo.p[j]) > pM) pM = Math.abs(Ux.K.nodo.p[j]); }
        const nod = [];
        for (let j = 0; j < nn; j++) {
          const a = Math.abs(N.mx[j]) + Math.abs(N.my[j]) + Math.abs(N.mxy[j]);
          if (a > 1e-3 * mM || Math.abs(Ux.K.nodo.p[j]) > 1e-3 * pM) nod.push(j);
        }
        const Cc = Ux.E.centro;
        let qM = 0;
        for (let e = 0; e < ne; e++) { const a = Math.abs(Cc.qx[e]) + Math.abs(Cc.qy[e]); if (a > qM) qM = a; }
        const el = [];
        for (let e = 0; e < ne; e++) if (Math.abs(Cc.qx[e]) + Math.abs(Cc.qy[e]) > 1e-3 * qM) el.push(e);
        return { nod, el, mM, pM };
      };

      /* --- traslaciones dentro de la celda de cada posición calculada --- */
      /* _exhaustivo: todas las posiciones de la rejilla, sin traslados (solo para contrastar en las pruebas) */
      const exhaustivo = !!tr._exhaustivo;
      let s = exhaustivo ? c : +tr.paso > 0 ? +tr.paso : Math.min(Math.max(0.5 * Lc, 2 * malla0), 2.5);
      const paso = Math.min(Math.max(malla0, c), s / 2);
      const cs = Math.max(1, Math.round(paso / c)), K = exhaustivo ? 0 : Math.min(Math.floor(s / 2 / (cs * c) + 1e-9), 2);
      const desplaz = [];
      for (let a = -K; a <= K; a++) for (let b = -K; b <= K; b++) desplaz.push({ di: a * cs, dj: b * cs, dx: a * cs * c, dy: b * cs * c });
      /* se traslada lo que cambia deprisa con la posición: lo que hay cerca de cada huella */
      const rCerca = Math.min(Math.max(Lc, 1), 3);
      const visto = new Int32Array(Math.max(nn, ne)), vistoE = new Int32Array(ne);
      let sello = 0;
      const d2 = ctx.dMedio(ctx.h);

      /* acumula un campo calculado en P0 trasladándolo a las posiciones vecinas que caben */
      const acumular = (P0, Ux, sop) => {
        U = Ux; maxAbajo = 0; maxArriba = 0; maxP = 0;
        for (const j of sop.nod) nodoAct(j, j);
        const crit = { abajo: maxAbajo, arriba: maxArriba, p: maxP };
        const huel0 = huellasEn(P0.ci, P0.cj), nh = huel0.length;
        const hx = Float64Array.from(huel0, hh => hh.x), hy = Float64Array.from(huel0, hh => hh.y);
        const ax = Float64Array.from(huel0, hh => hh.sx / 2 + pav), ay = Float64Array.from(huel0, hh => hh.sy / 2 + pav);
        const lim2 = 4 * d2 * d2;
        const fueraRuedas = (x, y, dx, dy) => {
          for (let i = 0; i < nh; i++) {
            const ex = Math.abs(x - hx[i] - dx) - ax[i], ey = Math.abs(y - hy[i] - dy) - ay[i];
            if ((ex > 0 ? ex * ex : 0) + (ey > 0 ? ey * ey : 0) < lim2) return false;
          }
          return true;
        };
        for (const e of sop.el) if (fueraRuedas(xcE[e], ycE[e], 0, 0)) elemAct(e, e);
        for (const D of desplaz) {
          if (!D.di && !D.dj) continue;
          const ci = P0.ci + D.di, cj = P0.cj + D.dj;
          if (ci < 0 || cj < 0 || ci >= nx || cj >= ny || !F[cj * nx + ci]) continue;
          sello++;
          for (let i = 0; i < nh; i++) {
            const xm = hx[i] + D.dx, ym = hy[i] + D.dy, rx = ax[i] + rCerca, ry = ay[i] + rCerca;
            R.nodosEn(xm - rx, xm + rx, ym - ry, ym + ry, j => {
              if (visto[j] === sello) return;
              visto[j] = sello;
              const k = R.nodo(nodos[j].x - D.dx, nodos[j].y - D.dy);
              if (k >= 0 && !fijoN[j] && !fijoN[k] && parecidos(dRN[j], dRN[k])) nodoAct(j, k);
            });
            R.elementosEn(xm - rx, xm + rx, ym - ry, ym + ry, e => {
              if (vistoE[e] === sello) return;
              vistoE[e] = sello;
              if (!fueraRuedas(xcE[e], ycE[e], D.dx, D.dy)) return;
              const k = R.elemento(xcE[e] - D.dx, ycE[e] - D.dy);
              if (k >= 0 && !fijoE[e] && !fijoE[k] && parecidos(dRE[e], dRE[k])) elemAct(e, k);
            });
          }
        }
        return crit;
      };

      /* --- la posición interior: se calcula primero, para medir hasta dónde llega --- */
      const Pst = pos(kStar);
      const cargaStar = vectorDe(Pst);
      const Ustar = resolver([cargaStar.Fv])[0];
      const sopStar = soporte(Ustar);
      let Rinf = 0;
      {
        const N = Ustar.E.nodo;
        for (const j of sopStar.nod) {
          const a = Math.abs(N.mx[j]) + Math.abs(N.my[j]) + Math.abs(N.mxy[j]);
          if (a > 0.02 * sopStar.mM || Math.abs(Ustar.K.nodo.p[j]) > 0.02 * sopStar.pM) Rinf = Math.max(Rinf, Math.hypot(nodos[j].x - Pst.x, nodos[j].y - Pst.y));
        }
      }
      const banda = Rinf + semiDiag;

      /* --- el campo interior trasladado a todas las posiciones en que cabe el vehículo: en
             cada punto se prueban los valores extremos del campo (en cada dirección de los
             momentos, la presión y el cortante), cada uno con el vehículo donde tendría que
             estar para dar ese valor allí; solo cuentan las posiciones posibles --- */
      if (!exhaustivo) {
        const N = Ustar.E.nodo, P = Ustar.K.nodo.p, Cc = Ustar.E.centro, TOP = 40;
        const mejores = (lista, valor) => lista.map(k => [valor(k), k]).filter(([v]) => v > 0)
          .sort((a, b) => b[0] - a[0]).slice(0, TOP).map(([, k]) => k);
        const listas = DIRS_M.map(([a1, a2, a3]) => mejores(sopStar.nod, k => a1 * N.mx[k] + a2 * N.my[k] + a3 * N.mxy[k]));
        listas.push(mejores(sopStar.nod, k => P[k]));
        const cabe = (x, y) => { const k = enCelda(x, y); return k >= 0 && F[k] === 1; };
        U = Ustar;
        for (let j = 0; j < nn; j++) {
          if (dRN[j] < Dlejos) continue;
          const xj = nodos[j].x, yj = nodos[j].y;
          for (const L of listas) {
            let usados = 0;
            for (const k of L) {
              if (dRN[k] < Dlejos || !cabe(xj - nodos[k].x + Pst.x, yj - nodos[k].y + Pst.y)) continue;
              nodoAct(j, k);
              if (++usados >= 2) break;
            }
          }
        }
        /* cortantes: los de los elementos a más de 2d de las ruedas */
        const huelS = huellasEn(Pst.ci, Pst.cj);
        const fuera = sopStar.el.filter(e => huelS.every(hh => aRect(xcE[e], ycE[e], hh.x, hh.y, hh.sx + 2 * pav, hh.sy + 2 * pav) >= 2 * d2));
        const listasQ = DIRS_Q.map(([a1, a2]) => mejores(fuera, k => a1 * Cc.qx[k] + a2 * Cc.qy[k]));
        for (let e = 0; e < ne; e++) {
          if (dRE[e] < Dlejos) continue;
          for (const L of listasQ) {
            let usados = 0;
            for (const k of L) {
              if (dRE[k] < Dlejos || !cabe(xcE[e] - xcE[k] + Pst.x, ycE[e] - ycE[k] + Pst.y)) continue;
              elemAct(e, k);
              if (++usados >= 2) break;
            }
          }
        }
      }

      /* --- posiciones que se calculan, en la banda de los rasgos (lo demás lo cubre el campo
             interior trasladado): a lo largo del borde del espacio libre y junto a zonas de canto,
             pilotes y muros rígidos, a un paso que cubren los traslados (2 m como mucho); en el
             resto de la banda, una malla más suelta --- */
      const enBanda = k => exhaustivo || dRasgo[k] * c < banda;
      const cercaInt = k => dInterior[k] * c < Dlejos + semiDiag;
      const borde = [];
      for (let k = 0; k < NC; k++) {
        if (!F[k]) continue;
        const i = k % nx;
        const l = i > 0 ? F[k - 1] : 0, r = i < nx - 1 ? F[k + 1] : 0, d = k >= nx ? F[k - nx] : 0, u = k + nx < NC ? F[k + nx] : 0;
        if (!(l && r && d && u)) borde.push({ k, esquina: (!l || !r) && (!d || !u) });
      }
      let iMin = nx, jMin = ny;
      for (let k = 0; k < NC; k++) if (F[k]) { iMin = Math.min(iMin, k % nx); jMin = Math.min(jMin, Math.floor(k / nx)); }
      const enMalla = (pasoM, filtro, sel) => {
        const ks = Math.max(1, Math.round(pasoM / c));
        for (let k = 0; k < NC; k++) {
          if (!F[k] || !filtro(k)) continue;
          if ((k % nx - iMin) % ks === 0 && (Math.floor(k / nx) - jMin) % ks === 0) sel.add(k);
        }
      };
      const porBorde = (pasoB, sel) => {
        const lado = Math.max(1, Math.round(0.75 * pasoB / c)), cubo = new Map();
        const cerca = k => {
          const i = k % nx, j = Math.floor(k / nx), bi = Math.floor(i / lado), bj = Math.floor(j / lado);
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
            for (const o2 of cubo.get((bi + a) + ',' + (bj + b)) || []) if (Math.max(Math.abs(o2 % nx - i), Math.abs(Math.floor(o2 / nx) - j)) < lado) return true;
          }
          return false;
        };
        const meter = k => { const kk = Math.floor(k % nx / lado) + ',' + Math.floor(Math.floor(k / nx) / lado); if (!cubo.has(kk)) cubo.set(kk, []); cubo.get(kk).push(k); sel.add(k); };
        borde.filter(b => b.esquina && enBanda(b.k)).forEach(b => meter(b.k));
        borde.filter(b => !b.esquina && enBanda(b.k)).forEach(b => { if (!cerca(b.k)) meter(b.k); });
      };
      const alcanceTraslado = Math.max(K * cs * c, c);
      let sB = exhaustivo ? c : Math.min(s, Math.max(2 * alcanceTraslado, 0.5));
      const NB = exhaustivo ? Infinity : 110, NG = exhaustivo ? Infinity : 45;
      let selB = new Set(), selG = new Set();
      for (let intento = 0; intento < 10; intento++) {
        selB = new Set();
        porBorde(sB, selB);
        enMalla(sB, k => enBanda(k) && cercaInt(k), selB);
        if (selB.size <= NB) break;
        sB *= 1.25;
      }
      for (let intento = 0; intento < 10; intento++) {
        selG = new Set();
        enMalla(s, k => enBanda(k) && !cercaInt(k), selG);
        if (selG.size <= NG) break;
        s *= 1.25;
      }
      let elegidas = [...new Set([...selB, ...selG])];
      elegidas = elegidas.filter(k => k !== kStar);

      /* --- las pésimas para el punzonamiento: cada rueda lo más cortada por el borde, y
             cada pilar con la mayor carga de ruedas a menos de 2d de su cara --- */
      const reps = [{ k: kStar, tipo: 'interior' }];
      const corte = (x, y, sx, sy, a) => {
        let fuera = 0;
        for (let t = 0; t < 24; t++) {
          const ang = 2 * Math.PI * (t + 0.5) / 24, cx = Math.cos(ang), cy = Math.sin(ang);
          const px = x + Math.sign(cx) * sx / 2 + a * cx, py = y + Math.sign(cy) * sy / 2 + a * cy;
          if (!dentroDeLosa(g, px, py)) fuera++;
        }
        return fuera / 24;
      };
      if (o.huellas.some(hh => hh.sx * hh.sy <= 2)) {
        const muestra = borde.length > 300 ? borde.filter((b, i) => b.esquina || i % Math.ceil(borde.length / 300) === 0) : borde;
        o.huellas.forEach((hh, fi) => {
          if (hh.sx * hh.sy > 2) return;
          let mejor = null;
          for (const b of muestra) {
            const x = RS.xc(b.k % nx) + hh.dx, y = RS.yc(Math.floor(b.k / nx)) + hh.dy;
            const f = corte(x, y, hh.sx + 2 * pav, hh.sy + 2 * pav, 2 * d2);
            if (f > 0.02 && (!mejor || f > mejor.f + 1e-9)) mejor = { k: b.k, f };
          }
          if (mejor && !reps.some(r => r.k === mejor.k)) reps.push({ k: mejor.k, tipo: 'borde', huella: fi });
        });
      }
      (m.cargas.pilares || []).forEach((pc, ip) => {
        const alc = +pc.bx / 2 + +pc.by / 2 + 2 * d2 + semiDiag + 0.5;
        const [i0, j0] = RS.celda(+pc.x - alc, +pc.y - alc), [i1, j1] = RS.celda(+pc.x + alc, +pc.y + alc);
        let mejor = null;
        for (let j = Math.max(j0, 0); j <= Math.min(j1, ny - 1); j++) for (let i = Math.max(i0, 0); i <= Math.min(i1, nx - 1); i++) {
          const k = j * nx + i;
          if (!F[k]) continue;
          let carga = 0, dmin = INF;
          for (const hh of o.huellas) {
            const d = aRect(RS.xc(i) + hh.dx, RS.yc(j) + hh.dy, +pc.x, +pc.y, +pc.bx, +pc.by) - Math.max(hh.sx, hh.sy) / 2;
            if (d < 2 * d2) carga += hh.P;
            dmin = Math.min(dmin, d);
          }
          if (carga > 0 && (!mejor || carga > mejor.carga + 1e-9 || (Math.abs(carga - mejor.carga) < 1e-9 && dmin < mejor.dmin))) mejor = { k, carga, dmin };
        }
        if (mejor) reps.push({ k: mejor.k, tipo: 'pilar', pilar: ip });
      });

      /* --- todas las que se calculan: la interior ya está; las demás, de ocho en ocho --- */
      /* ordenadas a lo largo de la numeración, para que cada bloque de ocho quede junto y su ventana sea corta */
      const lista = [...new Set([...elegidas, ...reps.map(r => r.k)])].filter(k => k !== kStar)
        .sort((p, q) => (porCol ? RS.xc(p % nx) - RS.xc(q % nx) : RS.yc(Math.floor(p / nx)) - RS.yc(Math.floor(q / nx))));
      const semiVentana = Rinf + semiDiag + Math.max(Lc, 1);
      const repDe = new Map();
      reps.forEach(r => { if (!repDe.has(r.k)) repDe.set(r.k, []); repDe.get(r.k).push(r); });
      const procesar = (P0, carga, Ux) => {
        const sop = P0.k === kStar ? sopStar : soporte(Ux);
        const crit = acumular(P0, Ux, sop);
        /* los pilotes, el despegue y el caso para el hundimiento */
        pil.forEach((p, i) => {
          const rc = C.CAR.sol.reaccionesApoyo[p.ap] + (q > 0 && Uz ? q * kPil[i] * Uz.K.nodo.w[p.nodo] : 0) + kPil[i] * Ux.K.nodo.w[p.nodo];
          const re = C.ELU.sol.reaccionesApoyo[p.ap] + (q > 0 && Uz ? gQ * q * kPil[i] * Uz.E.nodo.w[p.nodo] : 0) + gQ * kPil[i] * Ux.E.nodo.w[p.nodo];
          pilotes.Rcar[i] = Math.max(pilotes.Rcar[i], rc); pilotes.RcarMin[i] = Math.min(pilotes.RcarMin[i], rc);
          pilotes.Relu[i] = Math.max(pilotes.Relu[i], re); pilotes.ReluMin[i] = Math.min(pilotes.ReluMin[i], re);
        });
        /* GT2-35: las posiciones en que la losa despegaría se apuntan: la superposición con la
           zona apoyada sin tráfico deja de valer y el cálculo las rehace con el contacto completo */
        if (m.subsuelo.sinTraccion !== false) {
          let aqui = false;
          for (let j = 0; j < nn; j++) if ((Kb.w[j] > 0 && Kb.w[j] + Ux.K.nodo.w[j] <= 0) || (Eb.w[j] > 0 && Eb.w[j] + gQ * Ux.E.nodo.w[j] <= 0)) { aqui = true; break; }
          if (aqui) {
            despega = true;
            salida.despegues.push({ vehiculo: vi, nombre: v.nombre, ang: o.ang, x: P0.x, y: P0.y, phi, psi2, q, crit,
              M: Math.hypot(carga.Mx || 0, carga.My || 0), V: carga.total,
              huellas: huellasEn(P0.ci, P0.cj).map(hh => ({ ...hh, P: hh.P * phi })) });
          }
        }
        salida.casos.push({ vehiculo: vi, ang: o.ang, x: P0.x, y: P0.y, V: carga.total, Mx: carga.Mx, My: carga.My, q, crit });
        const rr = repDe.get(P0.k);
        if (rr) {
          const E0n = C.ELU.campos.nodo, pE = new Float64Array(nn);
          for (let j = 0; j < nn; j++) {
            const w = E0n.w[j] + gQ * ((q > 0 && Uz ? q * Uz.E.nodo.w[j] : 0) + Ux.E.nodo.w[j]);
            pE[j] = w > 0 ? Eb.p[j] + gQ * Ux.E.nodo.p[j] : 0;
          }
          rr.forEach(r => salida.reps.push({ ...r, vehiculo: vi, ang: o.ang, x: P0.x, y: P0.y, pE,
            huellas: huellasEn(P0.ci, P0.cj).map((hh, fi) => ({ ...hh, P: hh.P * phi, fi })), q, phi }));
        }
        [['abajo', crit.abajo], ['arriba', crit.arriba], ['p', crit.p]].forEach(([clave, val]) => {
          const actual = infoV.criticas[clave];
          if (!actual || val > actual.valor) infoV.criticas[clave] = { valor: val, ang: o.ang, x: P0.x, y: P0.y, huellas: huellasEn(P0.ci, P0.cj), gx: o.gx, gy: o.gy };
        });
      };
      procesar(Pst, cargaStar, Ustar);
      for (let b = 0; b < lista.length; b += 8) {
        const bloque = lista.slice(b, b + 8).map(pos);
        const cargas = bloque.map(vectorDe);
        const as = bloque.map(P0 => (porCol ? P0.x : P0.y));
        const sols = resolver(cargas.map(cc => cc.Fv), ventanaDe(Math.min(...as) - semiVentana, Math.max(...as) + semiVentana));
        bloque.forEach((P0, r) => procesar(P0, cargas[r], sols[r]));
      }
      infoV.posiciones += lista.length + 1;
      infoV.paso = s;
      infoV.orientaciones.push({ ang: o.ang, interior: { x: Pst.x, y: Pst.y }, alcance: Rinf, posiciones: lista.length + 1, gx: o.gx, gy: o.gy,
                                 huellas: o.huellas });
    });

    if (!hayAlguna) {
      infoV.sinSitio = true;
      avisos.push(`El vehículo «${v.nombre}» no cabe en ninguna posición de la losa${zonas.length ? ' ni de sus zonas de circulación' : ''}`
        + (margen > 0 ? ` a ${String(margen).replace('.', ',')} m del borde` : '') + ': no se ha comprobado.');
    }
    /* GT2-35: el aviso, con lo que haga el cálculo al rehacer esas posiciones (calculo.js) */
    if (despega) infoV.despega = true;
  });

  /* el aviso de la malla: las huellas, ya repartidas, deben medir al menos lo que un elemento */
  const huellaMin = Math.min(...vehs.flatMap(v => orientaciones(v, 'x')[0].huellas.map(hh => Math.min(hh.sx, hh.sy))));
  if (isFinite(huellaMin) && huellaMin + 2 * pav + ctx.h < 0.75 * malla0) {
    avisos.push(`Las huellas de las ruedas, repartidas hasta el plano medio de la losa, miden ${(huellaMin + 2 * pav + ctx.h).toFixed(2).replace('.', ',')} m, `
      + `menos que la malla (${malla0.toFixed(2).replace('.', ',')} m): con una malla más fina el momento bajo la rueda sale mejor.`);
  }
  salida.tiempo = Date.now() - t0;
  salida.uZonaE = Uz ? Uz.uE : null;
  return salida;
}

/**
 * Punzonamiento bajo las ruedas (cada una y los grupos que se solapan) y de los
 * pilares con ruedas al lado, en las posiciones pésimas.
 * @param {object} T    resultado de envolventeTrafico
 * @param {object} ctx  {g, malla, mat, EX, C, cantoEn, dMedio, rhoDe, pesoLosa(hc), Del}
 */
export function punzonamientoTrafico(T, ctx) {
  const { g, malla, mat, EX, C } = ctx;
  const gQ = EX.gQ, pav = Math.max(+(ctx.m.trafico || {}).pavimento || 0, 0);
  const dentro = (x, y) => dentroDeLosa(g, x, y);
  const zonas = T.zonas;
  const enZona = (x, y) => !zonas.length || zonas.some(z => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1);
  const ruedas = [], pilares = [];
  for (const r of T.reps) {
    /* la presión de cálculo con el vehículo en esa posición, interpolada entre los nodos */
    const presion = (x, y) => {
      const l = localizar(malla, x, y);
      if (!l) return 0;
      const n4 = malla.elementos[l.ie].n, a = l.xi, b = l.eta, P = r.pE;
      return Math.max((1 - a) * (1 - b) * P[n4[0]] + a * (1 - b) * P[n4[1]] + a * b * P[n4[2]] + (1 - a) * b * P[n4[3]], 0);
    };
    const areas = r.huellas.map(hh => ({ ...hh, ax: hh.sx + 2 * pav, ay: hh.sy + 2 * pav }));
    const cargaSup = excluir => (x, y) => {
      let s = r.q > 0 && enZona(x, y) ? gQ * r.q : 0;
      for (const a of areas) {
        if (excluir.has(a.fi)) continue;
        if (Math.abs(x - a.x) <= a.ax / 2 && Math.abs(y - a.y) <= a.ay / 2) s += gQ * a.P / (a.ax * a.ay);
      }
      return s;
    };
    if (r.tipo === 'pilar') {
      const pc = ctx.m.cargas.pilares[r.pilar];
      const base = ctx.punzPilar(r.pilar, presion, cargaSup(new Set()));
      pilares.push({ ...base, pilar: r.pilar, vehiculo: r.vehiculo, x: r.x, y: r.y, ang: r.ang, p: pc });
      continue;
    }
    /* ruedas: una a una, y los grupos cuyos perímetros a 2d se solapan */
    const conc = areas.filter(a => a.ax * a.ay <= 2);
    const hcDe = a => ctx.cantoEn(a.x, a.y);
    const prueba = (grupo) => {
      const x0 = Math.min(...grupo.map(a => a.x - a.ax / 2)), x1 = Math.max(...grupo.map(a => a.x + a.ax / 2));
      const y0 = Math.min(...grupo.map(a => a.y - a.ay / 2)), y1 = Math.max(...grupo.map(a => a.y + a.ay / 2));
      const p = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, bx: x1 - x0, by: y1 - y0 };
      const hc = Math.min(...grupo.map(hcDe));
      const VEd = gQ * grupo.reduce((t, a) => t + a.P, 0);
      const z = punzonamiento({ p, VEd, presion, pesoLosa: ctx.pesoLosa(hc), dentro, d: ctx.dMedio(hc), h: hc,
        rho: ctx.rhoDe('inf', hc), H: mat.H, phiCerco: mat.phiPunz, fyk: mat.A.fyk, cargaSup: cargaSup(new Set(grupo.map(a => a.fi))),
        betaInterior: 1 });
      return { ...z, VEd, p, hc, huellas: grupo.map(a => a.fi), vehiculo: r.vehiculo, tipo: r.tipo, x: r.x, y: r.y, ang: r.ang,
               posHuellas: areas.map(a => ({ x: a.x, y: a.y, sx: a.sx, sy: a.sy })) };
    };
    const cuales = r.tipo === 'borde' ? conc.filter(a => a.fi === r.huella) : conc;
    cuales.forEach(a => ruedas.push(prueba([a])));
    /* grupos: las ruedas a menos de 4d unas de otras, de la que se prueba en borde o de todas */
    const visto = new Set();
    conc.forEach(a => {
      if (visto.has(a.fi)) return;
      const grupo = [a]; visto.add(a.fi);
      for (let i = 0; i < grupo.length; i++) conc.forEach(b => {
        if (visto.has(b.fi)) return;
        const gx = Math.max(Math.abs(grupo[i].x - b.x) - (grupo[i].ax + b.ax) / 2, 0), gy = Math.max(Math.abs(grupo[i].y - b.y) - (grupo[i].ay + b.ay) / 2, 0);
        if (Math.hypot(gx, gy) < 4 * ctx.dMedio(Math.min(hcDe(grupo[i]), hcDe(b)))) { grupo.push(b); visto.add(b.fi); }
      });
      if (grupo.length > 1 && (r.tipo !== 'borde' || grupo.some(x => x.fi === r.huella))) ruedas.push({ ...prueba(grupo), grupo: true });
    });
  }
  return { ruedas, pilares };
}

