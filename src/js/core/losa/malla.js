/* ============================================================
   HINCA Suite · Losas · Malla
   ------------------------------------------------------------
   La losa se describe como unión de rectángulos (las formas en
   L, en T o en U de las plantas reales) y, si hace falta, de un
   polígono con lados inclinados, menos huecos rectangulares. La
   malla es una rejilla que pasa por todos los bordes, por las
   caras de los pilares, por los muros, por las zonas de canto y
   por los pilotes, de modo que cada carga y cada apoyo caen sobre
   líneas de nodos, y que se afina alrededor de pilares y pilotes,
   donde los momentos cambian deprisa. Se quedan los elementos
   cuyo centro está dentro de la losa: un lado inclinado queda
   escalonado al paso de la malla, y su muelle de borde se corrige
   para que valga lo que la longitud real del lado.
   ============================================================ */

/** Vértices del polígono de la planta, si los hay (tres o más). */
export function poligonoDe(geom) {
  const P = (geom.poligono || []).filter(v => v && isFinite(+v.x) && isFinite(+v.y) && v.x !== '' && v.y !== '' && v.x !== null && v.y !== null)
    .map(v => ({ x: +v.x, y: +v.y }));
  return P.length >= 3 ? P : null;
}

/* distancia de un punto a un segmento */
function distSegmento(x, y, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 > 0 ? Math.min(Math.max(((x - a.x) * dx + (y - a.y) * dy) / L2, 0), 1) : 0;
  return Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy));
}

/** ¿Está el punto dentro del polígono (o en su contorno, con la tolerancia)? */
export function dentroDePoligono(P, x, y, tol = 1e-9) {
  let dentro = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j];
    if (distSegmento(x, y, a, b) <= tol) return true;
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) dentro = !dentro;
  }
  return dentro;
}

/** ¿Está el punto dentro de la losa (unión de partes y polígono, menos huecos)? */
export function dentroDeLosa(geom, x, y, tol = 1e-9) {
  const en = r => x >= Math.min(r.x0, r.x1) - tol && x <= Math.max(r.x0, r.x1) + tol
    && y >= Math.min(r.y0, r.y1) - tol && y <= Math.max(r.y0, r.y1) + tol;
  const enEstricto = r => x > Math.min(r.x0, r.x1) + tol && x < Math.max(r.x0, r.x1) - tol
    && y > Math.min(r.y0, r.y1) + tol && y < Math.max(r.y0, r.y1) - tol;
  const P = poligonoDe(geom);
  return ((geom.partes || []).some(en) || (!!P && dentroDePoligono(P, x, y, tol))) && !(geom.huecos || []).some(enEstricto);
}

/** Caja que envuelve la losa. */
export function cajaLosa(geom) {
  const P = geom.partes || [], V = poligonoDe(geom) || [];
  const xs = [...P.flatMap(r => [r.x0, r.x1]), ...V.map(v => v.x)].map(Number);
  const ys = [...P.flatMap(r => [r.y0, r.y1]), ...V.map(v => v.y)].map(Number);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/* medida de una unión de intervalos, menos otros */
function medida(dentro, fuera) {
  const U = dentro.filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const union = [];
  for (const [a, b] of U) {
    if (union.length && a <= union[union.length - 1][1]) union[union.length - 1][1] = Math.max(union[union.length - 1][1], b);
    else union.push([a, b]);
  }
  let m = 0;
  for (const [a, b] of union) {
    let seg = [[a, b]];
    for (const [c, d] of fuera) {
      seg = seg.flatMap(([p, q]) => (d <= p || c >= q ? [[p, q]] : [[p, Math.min(q, c)], [Math.max(p, d), q]].filter(([u, v]) => v > u)));
    }
    m += seg.reduce((t, [p, q]) => t + q - p, 0);
  }
  return m;
}

/**
 * Área exacta de la losa: por bandas verticales entre todas las abscisas en
 * las que algo cambia (bordes, vértices y cruces de los lados inclinados con
 * los bordes horizontales). Dentro de cada banda la longitud cortada varía
 * linealmente, así que basta con medirla en su centro.
 */
export function areaLosa(geom) {
  const R = geom.partes || [], Hh = geom.huecos || [], P = poligonoDe(geom);
  const xs = new Set([...R, ...Hh].flatMap(r => [+r.x0, +r.x1]));
  const yh = [...new Set([...R, ...Hh].flatMap(r => [+r.y0, +r.y1]))];
  if (P) P.forEach((a, i) => {
    xs.add(a.x);
    const b = P[(i + 1) % P.length];
    if (Math.abs(b.y - a.y) > 1e-12) yh.forEach(y => {
      const t = (y - a.y) / (b.y - a.y);
      if (t > 0 && t < 1) xs.add(a.x + t * (b.x - a.x));
    });
  });
  const X = [...xs].sort((a, b) => a - b);
  let A = 0;
  for (let i = 0; i < X.length - 1; i++) {
    const w = X[i + 1] - X[i];
    if (w < 1e-12) continue;
    const x = (X[i] + X[i + 1]) / 2;
    const dentro = R.filter(r => x > Math.min(r.x0, r.x1) && x < Math.max(r.x0, r.x1))
      .map(r => [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)]);
    if (P) {
      const cortes = [];
      P.forEach((a, k) => {
        const b = P[(k + 1) % P.length];
        if ((a.x > x) !== (b.x > x)) cortes.push(a.y + (x - a.x) * (b.y - a.y) / (b.x - a.x));
      });
      cortes.sort((p, q) => p - q);
      for (let k = 0; k + 1 < cortes.length; k += 2) dentro.push([cortes[k], cortes[k + 1]]);
    }
    const fuera = Hh.filter(r => x > Math.min(r.x0, r.x1) && x < Math.max(r.x0, r.x1))
      .map(r => [Math.min(r.y0, r.y1), Math.max(r.y0, r.y1)]);
    A += w * medida(dentro, fuera);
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
 * @param {object} geom    {partes, huecos, poligono, zonas, malla: tamaño objetivo (m)}
 * @param {object} cargas  {pilares: [{x, y, bx, by}], lineas: [{x0, y0, x1, y1}], zonas: [{x0, y0, x1, y1}]}
 * @param {object} o       {pilotes: [{x, y, D}], refino, radioRefino}
 * @returns {{nodos, elementos, bordes, xs, ys}}
 */
export const TOL_CORTE = 0.005;                    // m: GT2-43
export function generarMalla(geom, cargas = {}, o = {}) {
  const h = Math.max(+geom.malla || 0.5, 0.1);
  const pil = cargas.pilares || [], lin = cargas.lineas || [], zon = cargas.zonas || [];
  const pts = (o.pilotes || []).filter(p => isFinite(+p.x) && isFinite(+p.y));
  const P = poligonoDe(geom);
  const caja = cajaLosa(geom);
  const enCaja = (v, a, b) => v >= a - 1e-9 && v <= b + 1e-9;
  const cx = [caja.x0, caja.x1], cy = [caja.y0, caja.y1];
  for (const r of [...(geom.partes || []), ...(geom.huecos || []), ...(geom.zonas || [])]) { cx.push(+r.x0, +r.x1); cy.push(+r.y0, +r.y1); }
  /* GT2-43: los bordes de las zonas de carga y del afinado son cortes «blandos»: la carga de zona
     se integra por solape, así que no necesitan línea de malla. Si caen a menos de TOL_CORTE de
     otro corte se omiten (un elemento de 0,1 mm mal condiciona el sistema); los de la geometría,
     pilares, pilotes y muros se conservan exactos */
  const bx = [], by = [];
  for (const r of zon) { bx.push(+r.x0, +r.x1); by.push(+r.y0, +r.y1); }
  if (P) P.forEach(v => { cx.push(v.x); cy.push(v.y); });
  for (const p of pil) {
    cx.push(p.x, p.x - (+p.bx || 0) / 2, p.x + (+p.bx || 0) / 2);
    cy.push(p.y, p.y - (+p.by || 0) / 2, p.y + (+p.by || 0) / 2);
  }
  for (const p of pts) {
    const r = 0.443 * (+p.D || 0);                      // el cuadrado de la misma área que el pilote
    cx.push(+p.x, +p.x - r, +p.x + r); cy.push(+p.y, +p.y - r, +p.y + r);
  }
  for (const l of lin) { cx.push(l.x0, l.x1); cy.push(l.y0, l.y1); }
  /* afinado alrededor de pilares y pilotes: la mitad del tamaño dentro de 1,5 m */
  const hr = o.refino || h / 2, rr = o.radioRefino ?? 1.5;
  const centros = [...pil, ...pts.map(p => ({ x: +p.x, y: +p.y }))];
  if (rr > 0) for (const p of centros) { bx.push(p.x - rr, p.x + rr); by.push(p.y - rr, p.y + rr); }
  const limpia = (L, a, b) => [...new Set(L.filter(v => isFinite(v) && enCaja(v, a, b)).map(v => Math.round(v * 1e6) / 1e6))]
    .sort((p, q) => p - q);
  const conBlandos = (duros, blandos) => {
    const out = duros.slice();
    for (const v of blandos) if (!out.some(u => Math.abs(u - v) < TOL_CORTE)) out.push(v);
    return out.sort((p, q) => p - q);
  };
  const cortesX = conBlandos(limpia(cx, caja.x0, caja.x1), limpia(bx, caja.x0, caja.x1));
  const cortesY = conBlandos(limpia(cy, caja.y0, caja.y1), limpia(by, caja.y0, caja.y1));
  const xs = divisiones(cortesX, h, centros.map(p => p.x), hr, rr);
  const ys = divisiones(cortesY, h, centros.map(p => p.y), hr, rr);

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
    frac: 1,
  }));
  /* junto a un lado inclinado el elemento queda en parte fuera: la fracción de
     su superficie que está dentro escala sus cargas repartidas y su terreno */
  if (P) {
    const lados = P.map((a, k) => ({ a, b: P[(k + 1) % P.length] }));
    for (const e of elementos) {
      const xc = e.x0 + e.a / 2, yc = e.y0 + e.b / 2, r = Math.hypot(e.a, e.b) / 2;
      if (!lados.some(({ a, b }) => distSegmento(xc, yc, a, b) < r)) continue;
      let n = 0;
      for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) {
        if (dentroDeLosa(geom, e.x0 + (p + 0.5) * e.a / 6, e.y0 + (q + 0.5) * e.b / 6)) n++;
      }
      e.frac = n / 36;
    }
  }

  /* bordes: lados de elemento que no comparte otro elemento */
  const cuenta = new Map();
  const lado = (p, q) => (p < q ? p + '-' + q : q + '-' + p);
  elementos.forEach(e => {
    for (let k = 0; k < 4; k++) {
      const c = lado(e.n[k], e.n[(k + 1) % 4]);
      cuenta.set(c, (cuenta.get(c) || 0) + 1);
    }
  });
  /* bordes; junto a un lado inclinado del polígono el escalón mide más que el
     lado real, (|cos θ| + |sen θ|) veces: su muelle se reduce en esa proporción */
  const inclinados = P ? P.map((a, i) => ({ a, b: P[(i + 1) % P.length] }))
    .filter(({ a, b }) => Math.abs(b.x - a.x) > 1e-9 && Math.abs(b.y - a.y) > 1e-9) : [];
  const bordes = [];
  elementos.forEach(e => {
    for (let k = 0; k < 4; k++) {
      const n1 = e.n[k], n2 = e.n[(k + 1) % 4];
      if (cuenta.get(lado(n1, n2)) !== 1) continue;
      const A = nodos[n1], B = nodos[n2];
      const xm = (A.x + B.x) / 2, ym = (A.y + B.y) / 2, L = Math.hypot(B.x - A.x, B.y - A.y);
      let f = 1, dMin = 0.75 * Math.max(e.a, e.b) + 1e-9;
      for (const { a, b } of inclinados) {
        const d = distSegmento(xm, ym, a, b);
        if (d <= dMin) {
          const t = Math.atan2(b.y - a.y, b.x - a.x);
          f = 1 / (Math.abs(Math.cos(t)) + Math.abs(Math.sin(t))); dMin = d;
        }
      }
      bordes.push({ n1, n2, L, xm, ym, f });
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
