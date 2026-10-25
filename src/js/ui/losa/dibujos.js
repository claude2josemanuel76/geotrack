/* ============================================================
   HINCA Suite · Losas · Dibujos
   ------------------------------------------------------------
   Planta con la malla y las cargas, y mapas de color de los
   resultados (asientos, momentos, presiones, armadura), como
   cadenas SVG para el lienzo y para la nota de cálculo. La planta
   va con x a la derecha e y hacia arriba, como en los planos.
   ============================================================ */
import { cajaLosa } from '../../core/losa/malla.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const n1 = v => v.toFixed(1);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const texto = (x, y, t, o = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" font-size="${o.tam || 11}" fill="${o.color || '#33404f'}"`
  + ` text-anchor="${o.anc || 'start'}" font-weight="${o.peso || 400}">${esc(t)}</text>`;

/* encaje de la planta en el lienzo, con y hacia arriba */
function marco(caja, W, A, m) {
  const ancho = caja.x1 - caja.x0, alto = caja.y1 - caja.y0;
  const s = Math.min((W - m.izq - m.der) / ancho, (A - m.arr - m.aba) / alto);
  const ox = m.izq + (W - m.izq - m.der - ancho * s) / 2, oy = m.arr + (A - m.arr - m.aba - alto * s) / 2;
  return { s, X: x => ox + (x - caja.x0) * s, Y: y => oy + (caja.y1 - y) * s };
}

const rect = (T, r, extra) => {
  const x0 = Math.min(r.x0, r.x1), x1 = Math.max(r.x0, r.x1), y0 = Math.min(r.y0, r.y1), y1 = Math.max(r.y0, r.y1);
  return `<rect x="${n1(T.X(x0))}" y="${n1(T.Y(y1))}" width="${n1((x1 - x0) * T.s)}" height="${n1((y1 - y0) * T.s)}" ${extra}/>`;
};

/* contorno de la losa: los lados de la malla que no comparte otro elemento */
function contorno(malla, T, color = '#1d2733', w = 1.6) {
  return malla.bordes.map(b => {
    const A = malla.nodos[b.n1], B = malla.nodos[b.n2];
    return `<line x1="${n1(T.X(A.x))}" y1="${n1(T.Y(A.y))}" x2="${n1(T.X(B.x))}" y2="${n1(T.Y(B.y))}" stroke="${color}" stroke-width="${w}"/>`;
  }).join('');
}

/* pilares, muros y zonas encima de cualquier planta */
function cargas(m, T, o = {}) {
  const c = m.cargas;
  let s = '';
  (c.zonas || []).forEach((z, i) => {
    s += rect(T, z, 'fill="url(#rayado)" stroke="#8a6a3a" stroke-width="0.8" stroke-dasharray="4 2"');
    if (o.rotulos !== false) s += texto(T.X((z.x0 + z.x1) / 2), T.Y((z.y0 + z.y1) / 2) + 4, `Z${i + 1}`, { tam: 10, anc: 'middle', color: '#6b4f22', peso: 600 });
  });
  (c.lineas || []).forEach((l, i) => {
    s += `<line x1="${n1(T.X(l.x0))}" y1="${n1(T.Y(l.y0))}" x2="${n1(T.X(l.x1))}" y2="${n1(T.Y(l.y1))}" stroke="#4a5a6a" stroke-width="${Math.max(3, 0.25 * T.s)}" stroke-linecap="butt"/>`;
    if (o.rotulos !== false) s += texto(T.X((l.x0 + l.x1) / 2) + 6, T.Y((l.y0 + l.y1) / 2) - 6, `M${i + 1}`, { tam: 10, color: '#2e3d4d', peso: 600 });
  });
  (c.pilares || []).forEach((p, i) => {
    s += rect(T, { x0: p.x - p.bx / 2, y0: p.y - p.by / 2, x1: p.x + p.bx / 2, y1: p.y + p.by / 2 },
              'fill="#2e3d4d" stroke="#ffffff" stroke-width="0.8"');
    if (o.rotulos !== false) s += texto(T.X(p.x + p.bx / 2) + 3, T.Y(p.y + p.by / 2) - 3, `P${i + 1}`, { tam: 10, color: '#1d2733', peso: 700 });
  });
  return s;
}

const DEFS = `<defs><pattern id="rayado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  <line x1="0" y1="0" x2="0" y2="6" stroke="#c9a96b" stroke-width="1.4"/></pattern></defs>`;

/* cotas generales de la caja */
function cotas(caja, T) {
  const yb = T.Y(caja.y0) + 22, xr = T.X(caja.x1) + 22;
  let s = `<line x1="${n1(T.X(caja.x0))}" y1="${n1(yb)}" x2="${n1(T.X(caja.x1))}" y2="${n1(yb)}" stroke="#2f5f96"/>`;
  s += `<line x1="${n1(T.X(caja.x0))}" y1="${n1(yb - 4)}" x2="${n1(T.X(caja.x0))}" y2="${n1(yb + 4)}" stroke="#2f5f96"/>`;
  s += `<line x1="${n1(T.X(caja.x1))}" y1="${n1(yb - 4)}" x2="${n1(T.X(caja.x1))}" y2="${n1(yb + 4)}" stroke="#2f5f96"/>`;
  s += texto((T.X(caja.x0) + T.X(caja.x1)) / 2, yb + 14, `${f2(caja.x1 - caja.x0)} m`, { tam: 10.5, anc: 'middle', color: '#2f5f96', peso: 600 });
  s += `<line x1="${n1(xr)}" y1="${n1(T.Y(caja.y0))}" x2="${n1(xr)}" y2="${n1(T.Y(caja.y1))}" stroke="#2f5f96"/>`;
  s += `<line x1="${n1(xr - 4)}" y1="${n1(T.Y(caja.y0))}" x2="${n1(xr + 4)}" y2="${n1(T.Y(caja.y0))}" stroke="#2f5f96"/>`;
  s += `<line x1="${n1(xr - 4)}" y1="${n1(T.Y(caja.y1))}" x2="${n1(xr + 4)}" y2="${n1(T.Y(caja.y1))}" stroke="#2f5f96"/>`;
  s += texto(xr + 8, (T.Y(caja.y0) + T.Y(caja.y1)) / 2 + 4, `${f2(caja.y1 - caja.y0)} m`, { tam: 10.5, color: '#2f5f96', peso: 600 });
  /* ejes */
  const x0 = T.X(caja.x0) - 28, y0 = T.Y(caja.y0) + 8;
  s += `<path d="M${n1(x0)} ${n1(y0)} h22 M${n1(x0)} ${n1(y0)} v-22" stroke="#7b8694" stroke-width="1.2" fill="none"/>`;
  s += texto(x0 + 25, y0 + 4, 'x', { tam: 10, color: '#7b8694' }) + texto(x0 - 3, y0 - 25, 'y', { tam: 10, color: '#7b8694' });
  return s;
}

/** Planta de la losa, con la malla si hay cálculo. */
export function plantaLosa(m, malla, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560;
  const caja = cajaLosa(m.geom);
  const T = marco(caja, W, A, { izq: 60, der: 90, arr: 26, aba: 50 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += DEFS + `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  (m.geom.partes || []).forEach(r => { s += rect(T, r, 'fill="#e4e9ef" stroke="none"'); });
  (m.geom.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
  if (malla) {
    s += malla.elementos.map(e => `<rect x="${n1(T.X(e.x0))}" y="${n1(T.Y(e.y0 + e.b))}" width="${n1(e.a * T.s)}" height="${n1(e.b * T.s)}" fill="none" stroke="#b9c3cf" stroke-width="0.4"/>`).join('');
    s += contorno(malla, T);
  } else {
    (m.geom.partes || []).forEach(r => { s += rect(T, r, 'fill="none" stroke="#1d2733" stroke-width="1.4"'); });
  }
  s += cargas(m, T);
  s += cotas(caja, T);
  if (malla) s += texto(W - 10, A - 10, `${malla.nodos.length} nodos · ${malla.elementos.length} elementos`, { tam: 9.5, anc: 'end', color: '#7b8694' });
  return s + '</svg>';
}

/* ---------- escalas de color ---------- */
const mezcla = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
const RAMPA = {
  azul: [[247, 251, 255], [158, 202, 225], [66, 146, 198], [8, 69, 148]],
  naranja: [[255, 245, 235], [253, 190, 133], [230, 85, 13], [127, 39, 4]],
  verde: [[247, 252, 245], [161, 217, 155], [65, 171, 93], [0, 90, 50]],
};
function colorSecuencial(t, rampa) {
  const r = RAMPA[rampa] || RAMPA.azul, x = Math.min(Math.max(t, 0), 1) * (r.length - 1);
  const i = Math.min(Math.floor(x), r.length - 2);
  return rgb(mezcla(r[i], r[i + 1], x - i));
}
function colorDivergente(t) {                                        // t en [−1, 1]
  const neg = [33, 102, 172], blanco = [247, 247, 247], pos = [178, 24, 43];
  return rgb(t < 0 ? mezcla(blanco, neg, Math.min(-t, 1)) : mezcla(blanco, pos, Math.min(t, 1)));
}

/**
 * Mapa de color de un campo nodal.
 * @param {object} R       resultado
 * @param {Float64Array} v valores por nodo
 * @param {object} o       {titulo, unidad, divergente, rampa, umbral: valor marcado en la leyenda, factor}
 */
export function mapaLosa(m, R, v, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560, malla = R.malla;
  const caja = cajaLosa(m.geom);
  const T = marco(caja, W, A, { izq: 40, der: 150, arr: 34, aba: 40 });
  const k = o.factor || 1;
  let vmin = Infinity, vmax = -Infinity, iMin = 0, iMax = 0;
  for (let i = 0; i < v.length; i++) { const x = v[i] * k; if (x < vmin) { vmin = x; iMin = i; } if (x > vmax) { vmax = x; iMax = i; } }
  const amp = Math.max(Math.abs(vmin), Math.abs(vmax), 1e-12);
  const lo = o.divergente ? -amp : Math.min(vmin, 0), hi = o.divergente ? amp : Math.max(vmax, 1e-12);
  const color = x => (o.divergente ? colorDivergente(x / amp) : colorSecuencial((x - lo) / (hi - lo || 1), o.rampa));
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += DEFS + `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  /* cada elemento, en cuatro cuartos con el valor de su esquina y del centro */
  malla.elementos.forEach(e => {
    const vc = e.n.reduce((t, nd) => t + v[nd] * k, 0) / 4;
    const cx = e.x0 + e.a / 2, cy = e.y0 + e.b / 2;
    [[0, e.x0, e.y0], [1, cx, e.y0], [2, cx, cy], [3, e.x0, cy]].forEach(([q, x0, y0]) => {
      const nd = e.n[q], val = (v[nd] * k + vc) / 2;
      s += `<rect x="${n1(T.X(x0))}" y="${n1(T.Y(y0 + e.b / 2))}" width="${n1(e.a / 2 * T.s + 0.4)}" height="${n1(e.b / 2 * T.s + 0.4)}" fill="${color(val)}"/>`;
    });
  });
  (m.geom.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
  s += contorno(malla, T);
  s += cargas(m, T, { rotulos: o.rotulos !== false });
  /* máximo y mínimo */
  const marca = (i, txt) => {
    const nd = malla.nodos[i], X = T.X(nd.x), Y = T.Y(nd.y);
    return `<circle cx="${n1(X)}" cy="${n1(Y)}" r="4" fill="none" stroke="#1d2733" stroke-width="1.4"/>`
      + texto(X + 6, Y - 6, txt, { tam: 10, color: '#1d2733', peso: 700 });
  };
  s += marca(iMax, `máx ${f1(vmax)}`);
  if (o.divergente || o.conMinimo) s += marca(iMin, `mín ${f1(vmin)}`);
  /* leyenda */
  const lx = W - 120, ly = 50, lh = A - 120;
  for (let j = 0; j < 60; j++) {
    const t = 1 - j / 59, val = lo + (hi - lo) * t;
    s += `<rect x="${lx}" y="${n1(ly + j * lh / 60)}" width="18" height="${n1(lh / 60 + 0.6)}" fill="${color(val)}"/>`;
  }
  s += `<rect x="${lx}" y="${ly}" width="18" height="${n1(lh)}" fill="none" stroke="#7b8694" stroke-width="0.6"/>`;
  for (let j = 0; j <= 5; j++) {
    const val = hi - (hi - lo) * j / 5, y = ly + lh * j / 5;
    s += texto(lx + 24, y + 4, f1(val), { tam: 10 });
  }
  if (o.umbral != null && o.umbral > lo && o.umbral < hi) {
    const y = ly + lh * (hi - o.umbral) / (hi - lo);
    s += `<line x1="${lx - 4}" y1="${n1(y)}" x2="${lx + 22}" y2="${n1(y)}" stroke="#1d2733" stroke-width="1.6"/>`
      + texto(lx - 6, y + 4, o.rotuloUmbral || '', { tam: 9, anc: 'end', color: '#1d2733', peso: 600 });
  }
  s += texto(lx, ly - 14, o.unidad || '', { tam: 10.5, peso: 600 });
  if (o.titulo) s += texto(40, 22, o.titulo, { tam: 12, peso: 700, color: '#1e3a32' });
  return s + '</svg>';
}
