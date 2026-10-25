/* ============================================================
   HINCA Suite · Losas · Malla
   ------------------------------------------------------------
   La losa se describe como unión de rectángulos (las formas en
   L, en T o en U de las plantas reales) menos huecos también
   rectangulares. La malla es una rejilla que pasa por todos los
   bordes, por las caras de los pilares y por los muros, de modo
   que cada carga cae sobre líneas de nodos, y que se afina
   alrededor de los pilares, donde los momentos cambian deprisa.
   Se quedan los elementos cuyo centro está dentro de la losa.
   ============================================================ */

/** ¿Está el punto dentro de la losa (unión de partes, menos huecos)? */
export function dentroDeLosa(geom, x, y, tol = 1e-9) {
  const en = r => x >= Math.min(r.x0, r.x1) - tol && x <= Math.max(r.x0, r.x1) + tol
    && y >= Math.min(r.y0, r.y1) - tol && y <= Math.max(r.y0, r.y1) + tol;
  const enEstricto = r => x > Math.min(r.x0, r.x1) + tol && x < Math.max(r.x0, r.x1) - tol
    && y > Math.min(r.y0, r.y1) + tol && y < Math.max(r.y0, r.y1) - tol;
  return (geom.partes || []).some(en) && !(geom.huecos || []).some(enEstricto);
}

/** Caja que envuelve la losa. */
export function cajaLosa(geom) {
  const P = geom.partes || [];
  return {
    x0: Math.min(...P.map(r => Math.min(r.x0, r.x1))), x1: Math.max(...P.map(r => Math.max(r.x0, r.x1))),
    y0: Math.min(...P.map(r => Math.min(r.y0, r.y1))), y1: Math.max(...P.map(r => Math.max(r.y0, r.y1))),
  };
}

/** Área de la losa (por la rejilla de sus propios bordes, exacta para rectángulos). */
export function areaLosa(geom) {
  const xs = [...new Set([...(geom.partes || []), ...(geom.huecos || [])].flatMap(r => [r.x0, r.x1]))].sort((a, b) => a - b);
  const ys = [...new Set([...(geom.partes || []), ...(geom.huecos || [])].flatMap(r => [r.y0, r.y1]))].sort((a, b) => a - b);
  let A = 0;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
    if (dentroDeLosa(geom, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) A += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
  }
  return A;
}

/* Divide [a, b] con paso que no pase de h, más fino cerca de los puntos de
   refinamiento (a menos de r de ellos, paso hr). Los cortes ya traen los
   límites c ± r de cada zona afinada, así que cada tramo está entero dentro
   o entero fuera. */
function divisiones(cortes, h, refs, hr, r) {
  const out = [cortes[0]];
  for (let i = 0; i < cortes.length - 1; i++) {
    const a = cortes[i], b = cortes[i + 1], L = b - a;
    if (L < 1e-6) continue;
    const m = (a + b) / 2;
    const cerca = refs.some(c => Math.abs(m - c) < r);
    const paso = cerca ? Math.min(h, hr) : h;
    const n = Math.max(1, Math.ceil(L / paso - 1e-9));
    for (let k = 1; k <= n; k++) out.push(a + L * k / n);
  }
  return out;
}

/**
 * @param {object} geom    {partes, huecos, malla: tamaño objetivo (m)}
 * @param {object} cargas  {pilares: [{x, y, bx, by}], lineas: [{x0, y0, x1, y1}], zonas: [{x0, y0, x1, y1}]}
 * @returns {{nodos, elementos, bordes, xs, ys}}
 */
export function generarMalla(geom, cargas = {}, o = {}) {
  const h = Math.max(+geom.malla || 0.5, 0.1);
  const pil = cargas.pilares || [], lin = cargas.lineas || [], zon = cargas.zonas || [];
  const caja = cajaLosa(geom);
  const enCaja = (v, a, b) => v >= a - 1e-9 && v <= b + 1e-9;
  const cx = [caja.x0, caja.x1], cy = [caja.y0, caja.y1];
  for (const r of [...(geom.partes || []), ...(geom.huecos || []), ...zon]) { cx.push(r.x0, r.x1); cy.push(r.y0, r.y1); }
  for (const p of pil) {
    cx.push(p.x, p.x - (+p.bx || 0) / 2, p.x + (+p.bx || 0) / 2);
    cy.push(p.y, p.y - (+p.by || 0) / 2, p.y + (+p.by || 0) / 2);
  }
  for (const l of lin) { cx.push(l.x0, l.x1); cy.push(l.y0, l.y1); }
  /* afinado alrededor de los pilares: la mitad del tamaño dentro de 1,5 m */
  const hr = o.refino || h / 2, rr = o.radioRefino ?? 1.5;
  if (rr > 0) for (const p of pil) { cx.push(p.x - rr, p.x + rr); cy.push(p.y - rr, p.y + rr); }
  const limpia = (L, a, b) => [...new Set(L.filter(v => isFinite(v) && enCaja(v, a, b)).map(v => Math.round(v * 1e6) / 1e6))]
    .sort((p, q) => p - q);
  const cortesX = limpia(cx, caja.x0, caja.x1), cortesY = limpia(cy, caja.y0, caja.y1);
  const xs = divisiones(cortesX, h, pil.map(p => p.x), hr, rr);
  const ys = divisiones(cortesY, h, pil.map(p => p.y), hr, rr);

  /* numeración por la dirección corta, para que la banda sea estrecha */
  const nx = xs.length, ny = ys.length;
  const porColumnas = nx >= ny;
  const idRejilla = (i, j) => (porColumnas ? i * ny + j : j * nx + i);
  const activos = [];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) {
    if (dentroDeLosa(geom, (xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) activos.push([i, j]);
  }
  const usados = new Set();
  activos.forEach(([i, j]) => { usados.add(idRejilla(i, j)); usados.add(idRejilla(i + 1, j));
                                 usados.add(idRejilla(i + 1, j + 1)); usados.add(idRejilla(i, j + 1)); });
  const orden = [...usados].sort((a, b) => a - b);
  const num = new Map(orden.map((g, k) => [g, k]));
  const nodos = orden.map(g => {
    const i = porColumnas ? Math.floor(g / ny) : g % nx, j = porColumnas ? g % ny : Math.floor(g / nx);
    return { x: xs[i], y: ys[j], i, j };
  });
  const elementos = activos.map(([i, j]) => ({
    i, j, x0: xs[i], y0: ys[j], a: xs[i + 1] - xs[i], b: ys[j + 1] - ys[j],
    n: [num.get(idRejilla(i, j)), num.get(idRejilla(i + 1, j)), num.get(idRejilla(i + 1, j + 1)), num.get(idRejilla(i, j + 1))],
  }));

  /* bordes: lados de elemento que no comparte otro elemento */
  const cuenta = new Map();
  const lado = (p, q) => (p < q ? p + '-' + q : q + '-' + p);
  elementos.forEach(e => {
    for (let k = 0; k < 4; k++) {
      const c = lado(e.n[k], e.n[(k + 1) % 4]);
      cuenta.set(c, (cuenta.get(c) || 0) + 1);
    }
  });
  const bordes = [];
  elementos.forEach(e => {
    for (let k = 0; k < 4; k++) {
      const n1 = e.n[k], n2 = e.n[(k + 1) % 4];
      if (cuenta.get(lado(n1, n2)) !== 1) continue;
      const A = nodos[n1], B = nodos[n2];
      bordes.push({ n1, n2, L: Math.hypot(B.x - A.x, B.y - A.y), xm: (A.x + B.x) / 2, ym: (A.y + B.y) / 2 });
    }
  });

  /* búsqueda rápida del elemento que contiene un punto */
  const celda = new Map(elementos.map((e, ie) => [e.i + ',' + e.j, ie]));
  return { nodos, elementos, bordes, xs, ys, celda };
}

/** Índice de intervalo de una rejilla ordenada que contiene v. */
export function intervalo(L, v) {
  let lo = 0, hi = L.length - 1;
  if (v <= L[0]) return 0;
  if (v >= L[hi]) return hi - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= v) lo = m; else hi = m; }
  return lo;
}
