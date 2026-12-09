/* ============================================================
   HINCA Suite · Losas · Dibujos
   ------------------------------------------------------------
   Planta con la malla y las cargas, mapas de color de los
   resultados (asientos, momentos, presiones, armadura), plano de
   armado por caras y cortes por un eje, como cadenas SVG para el
   lienzo y para la nota de cálculo. La planta va con x a la
   derecha e y hacia arriba, como en los planos.
   ============================================================ */
import { cajaLosa, poligonoDe, dentroDeLosa } from '../../core/losa/malla.js';
import { plantaDe } from '../../core/losa/planta.js';
import { tramaSuelo } from '../formas.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { huellasDe, galiboDe, largoDe, cargaTotal } from '../../core/losa/vehiculos.js';
import { nfDe } from '../../core/agua.js';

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

/* pilares, muros, zonas cargadas y pilotes encima de cualquier planta */
function cargas(m, T, o = {}) {
  const c = m.cargas;
  let s = '';
  (c.zonas || []).forEach((z, i) => {
    s += rect(T, z, 'fill="url(#rayado)" stroke="#8a6a3a" stroke-width="0.8" stroke-dasharray="4 2"');
    if (o.rotulos !== false) s += texto(T.X((z.x0 + z.x1) / 2), T.Y((z.y0 + z.y1) / 2) + 4, `Z${i + 1}`, { tam: 10, anc: 'middle', color: '#6b4f22', peso: 600 });
  });
  (c.lineas || []).forEach((l, i) => {
    const rigido = +l.hw > 0 && +l.t > 0;
    s += `<line x1="${n1(T.X(l.x0))}" y1="${n1(T.Y(l.y0))}" x2="${n1(T.X(l.x1))}" y2="${n1(T.Y(l.y1))}" stroke="${rigido ? '#1d2733' : '#4a5a6a'}" stroke-width="${Math.max(rigido ? 5 : 3, (rigido ? +l.t : 0.25) * T.s)}" stroke-linecap="butt"/>`;
    if (o.rotulos !== false) s += texto(T.X((l.x0 + l.x1) / 2) + 6, T.Y((l.y0 + l.y1) / 2) - 6, `M${i + 1}${rigido ? ' · rígido' : ''}`, { tam: 10, color: '#2e3d4d', peso: 600 });
  });
  (c.pilares || []).forEach((p, i) => {
    s += rect(T, { x0: p.x - p.bx / 2, y0: p.y - p.by / 2, x1: p.x + p.bx / 2, y1: p.y + p.by / 2 },
              'fill="#2e3d4d" stroke="#ffffff" stroke-width="0.8"');
    if (o.rotulos !== false) s += texto(T.X(p.x + p.bx / 2) + 3, T.Y(p.y + p.by / 2) - 3, `P${i + 1}`, { tam: 10, color: '#1d2733', peso: 700 });
  });
  ((m.subsuelo || {}).pilotes || []).forEach((p, i) => {
    if (!isFinite(+p.x) || !isFinite(+p.y)) return;
    const X = T.X(+p.x), Y = T.Y(+p.y), r = Math.max(4, (+p.D || 0.6) / 2 * T.s);
    s += `<circle cx="${n1(X)}" cy="${n1(Y)}" r="${n1(r)}" fill="#ffffff" stroke="#7a4a8c" stroke-width="1.6"/>`
      + `<path d="M${n1(X - r * 0.7)} ${n1(Y - r * 0.7)} L${n1(X + r * 0.7)} ${n1(Y + r * 0.7)} M${n1(X - r * 0.7)} ${n1(Y + r * 0.7)} L${n1(X + r * 0.7)} ${n1(Y - r * 0.7)}" stroke="#7a4a8c" stroke-width="1.2"/>`;
    if (o.rotulos !== false) s += texto(X + r + 3, Y + 4, `Pt${i + 1}`, { tam: 10, color: '#5e3570', peso: 700 });
  });
  return s;
}

/* zonas de canto distinto, rayadas en gris con su canto */
function zonasCanto(m, T, o = {}) {
  let s = '';
  (plantaDe(m.geom).zonas || []).forEach(z => {
    s += rect(T, z, 'fill="url(#canto)" stroke="#59677a" stroke-width="1" stroke-dasharray="6 3"');
    if (o.rotulos !== false) s += texto(T.X(Math.min(z.x0, z.x1)) + 4, T.Y(Math.max(z.y0, z.y1)) + 13, `h ${f2(+z.h)}`, { tam: 9.5, color: '#3b4a5c', peso: 600 });
  });
  return s;
}

const DEFS = `<defs><pattern id="rayado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  <line x1="0" y1="0" x2="0" y2="6" stroke="#c9a96b" stroke-width="1.4"/></pattern>
  <pattern id="canto" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
  <line x1="0" y1="0" x2="0" y2="8" stroke="#9aa6b4" stroke-width="1"/></pattern>
  <pattern id="refX" width="7" height="7" patternUnits="userSpaceOnUse">
  <line x1="0" y1="3.5" x2="7" y2="3.5" stroke="#2f5f96" stroke-width="1.3"/></pattern>
  <pattern id="refY" width="7" height="7" patternUnits="userSpaceOnUse">
  <line x1="3.5" y1="0" x2="3.5" y2="7" stroke="#b0362b" stroke-width="1.3"/></pattern></defs>`;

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
  const W = o.ancho || 900, A = o.alto || 560, G = plantaDe(m.geom);
  const caja = cajaLosa(G);
  const T = marco(caja, W, A, { izq: 60, der: 90, arr: 26, aba: 50 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += DEFS + `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  const P = poligonoDe(G);
  const pts = P ? P.map(v => `${n1(T.X(v.x))},${n1(T.Y(v.y))}`).join(' ') : '';
  (G.partes || []).forEach(r => { s += rect(T, r, 'fill="#e4e9ef" stroke="none"'); });
  if (P) s += `<polygon points="${pts}" fill="#e4e9ef" stroke="none"/>`;
  (G.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
  s += zonasCanto(m, T);
  if (malla) {
    s += malla.elementos.map(e => `<rect x="${n1(T.X(e.x0))}" y="${n1(T.Y(e.y0 + e.b))}" width="${n1(e.a * T.s)}" height="${n1(e.b * T.s)}" fill="none" stroke="#b9c3cf" stroke-width="0.4"/>`).join('');
    s += contorno(malla, T);
  } else {
    (G.partes || []).forEach(r => { s += rect(T, r, 'fill="none" stroke="#1d2733" stroke-width="1.4"'); });
  }
  /* el contorno real del polígono, sobre el escalonado de la malla */
  if (P) s += `<polygon points="${pts}" fill="none" stroke="#b0362b" stroke-width="1.2" stroke-dasharray="6 3"/>`;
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
  const W = o.ancho || 900, A = o.alto || 560, malla = R.malla, G = plantaDe(m.geom);
  const caja = cajaLosa(G);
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
  (G.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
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

/**
 * Plano de armado de una cara: la malla base en la leyenda y, encima, las zonas
 * de refuerzo de sus dos capas (x rayada en horizontal, y en vertical) con su
 * rótulo, como se lleva a obra.
 * @param {'inf'|'sup'} cara
 */
export function planoArmadoLosa(m, R, cara, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560, malla = R.malla, G = plantaDe(m.geom);
  const caja = cajaLosa(G);
  const T = marco(caja, W, A, { izq: 40, der: 200, arr: 34, aba: 36 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += DEFS + `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  s += malla.elementos.map(e => `<rect x="${n1(T.X(e.x0))}" y="${n1(T.Y(e.y0 + e.b))}" width="${n1(e.a * T.s + 0.3)}" height="${n1(e.b * T.s + 0.3)}" fill="#f2f4f7"/>`).join('');
  (G.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
  const zonas = R.plano.zonas.filter(z => z.cara === cara);
  zonas.forEach(z => {
    s += rect(T, z, `fill="url(#${z.dir === 'x' ? 'refX' : 'refY'})" fill-opacity=".85" stroke="${z.dir === 'x' ? '#2f5f96' : '#b0362b'}" stroke-width="1.2"`);
  });
  s += contorno(malla, T);
  s += cargas(m, T, { rotulos: false });
  /* rótulos de las zonas, en su esquina */
  zonas.forEach(z => {
    const color = z.dir === 'x' ? '#1f4a7a' : '#8e2a20';
    const X = T.X(Math.min(z.x0, z.x1)) + 3, Y = z.dir === 'x' ? T.Y(Math.max(z.y0, z.y1)) + 12 : T.Y(Math.min(z.y0, z.y1)) - 4;
    s += `<rect x="${n1(X - 2)}" y="${n1(Y - 10)}" width="${n1(8 + 6.2 * z.id.length)}" height="13" fill="#ffffff" fill-opacity=".85"/>`;
    s += texto(X, Y, z.id, { tam: 10, color, peso: 700 });
  });
  /* leyenda: la malla base y cada zona con sus barras */
  const lx = W - 190;
  let ly = 52;
  s += texto(lx, ly, cara === 'inf' ? 'Cara inferior' : 'Cara superior', { tam: 11.5, peso: 700, color: '#1e3a32' });
  ly += 18;
  s += texto(lx, ly, `Malla x e y: ${textoBarras((R.arm.mallas || {})[cara] || R.arm.base)}`, { tam: 10, color: '#33404f' });
  ly += 20;
  zonas.slice(0, 22).forEach(z => {
    s += `<rect x="${lx}" y="${n1(ly - 9)}" width="14" height="10" fill="url(#${z.dir === 'x' ? 'refX' : 'refY'})" stroke="${z.dir === 'x' ? '#2f5f96' : '#b0362b'}" stroke-width="0.8"/>`;
    s += texto(lx + 19, ly, `${z.id}: ${z.barras} Ø${z.phi} c/${z.s} L ${f2(z.L)} (${z.dir})`, { tam: 9.5 });
    ly += 15;
  });
  if (zonas.length > 22) s += texto(lx, ly, `… y ${zonas.length - 22} zonas más`, { tam: 9.5, color: '#7b8694' });
  if (!zonas.length) s += texto(lx, ly, 'Sin refuerzos: basta la malla', { tam: 10, color: '#1f6f4a' });
  if (o.titulo !== false) s += texto(40, 22, `Plano de armado · ${cara === 'inf' ? 'cara inferior' : 'cara superior'}`, { tam: 12, peso: 700, color: '#1e3a32' });
  return s + '</svg>';
}

/**
 * Sección transversal por un eje, a escala: el terreno por estratos, la losa con sus
 * zonas de canto y sus huecos, los pilares, los muros y los pilotes que corta, el
 * agua y las cotas; con cálculo, las mallas de las dos caras y los refuerzos que
 * cruza el corte.
 * @param {object} k  {dir: 'x' (corte a lo largo de x, por y = pos) o 'y', pos, nombre}
 */
export function seccionLosa(m, R, k, o = {}) {
  const W = o.ancho || 900;
  const G = plantaDe(m.geom), caja = cajaLosa(G);
  const enX = k.dir === 'x';
  const a0 = enX ? caja.x0 : caja.y0, a1 = enX ? caja.x1 : caja.y1, ancho = a1 - a0;
  const pt = s => (enX ? [s, k.pos] : [k.pos, s]);
  const h = +G.h, D = +G.D, zTop = -(D - h);
  /* tramos de losa a lo largo del corte, con su canto */
  const N = 1600, tramos = [];
  for (let i = 0; i < N; i++) {
    const s = a0 + (i + 0.5) * ancho / N, [x, y] = pt(s);
    const hz = dentroDeLosa(G, x, y) ? cantoZona(G, x, y) : 0;
    const t = tramos[tramos.length - 1];
    if (t && Math.abs(t.h - hz) < 1e-9) t.s1 = a0 + (i + 1) * ancho / N;
    else tramos.push({ s0: a0 + i * ancho / N, s1: a0 + (i + 1) * ancho / N, h: hz });
  }
  const losa = tramos.filter(t => t.h > 0);
  const hMax = Math.max(h, ...losa.map(t => t.h));
  const prof = Math.min(Math.max(0.22 * ancho, 2.5), 6);
  const zFondo = zTop - hMax - prof, zArriba = Math.max(zTop + 1.6, 0.8);
  const mg = Math.max(1.2, 0.08 * ancho), s0 = a0 - mg, s1 = a1 + mg;
  const izq = 70, der = 175, arr = 34, aba = 42;
  /* el alto, el que pide el dibujo a escala con todo el ancho (entre 320 y 560) */
  const A = o.alto || Math.round(Math.min(Math.max((zArriba - zFondo) * (W - izq - der) / (s1 - s0) + arr + aba, 320), 560));
  const esc = Math.min((W - izq - der) / (s1 - s0), (A - arr - aba) / (zArriba - zFondo));
  const ox = izq + (W - izq - der - (s1 - s0) * esc) / 2, oy = arr + (A - arr - aba - (zArriba - zFondo) * esc) / 2;
  const X = s => ox + (s - s0) * esc, Y = z => oy + (zArriba - z) * esc;
  const rectSZ = (sa, sb, za, zb, extra) => `<rect x="${n1(X(sa))}" y="${n1(Y(Math.max(za, zb)))}" width="${n1((sb - sa) * esc)}" height="${n1(Math.abs(zb - za) * esc)}" ${extra}/>`;
  const estratos = m.estratos || [];
  const TR = estratos.map((e, i) => tramaSuelo(i, e.dr, 'sl'));
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<defs>${TR.map(t => t.def).join('')}<pattern id="slHorm" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`
     + `<rect width="6" height="6" fill="#d3d8de"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b3bac3" stroke-width="1"/></pattern></defs>`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  /* el terreno por estratos, desde la superficie */
  let z = 0;
  estratos.forEach((e, i) => {
    const za = z, zb = i === estratos.length - 1 ? zFondo : Math.max(z - (+e.e || 0), zFondo);
    z -= +e.e || 0;
    if (za <= zFondo) return;
    s += rectSZ(s0, s1, za, zb, `fill="url(#${TR[i].id})" stroke="none"`);
    if (zb > zFondo) s += `<line x1="${n1(X(s0))}" y1="${n1(Y(zb))}" x2="${n1(X(s1))}" y2="${n1(Y(zb))}" stroke="#8a96a3" stroke-width="0.6" stroke-dasharray="4 3"/>`;
  });
  /* sobre la losa y en sus huecos no hay terreno: la excavación hasta la cara inferior */
  tramos.forEach(t => {
    if (t.h > 0) s += rectSZ(t.s0, t.s1, Math.max(0, zTop + 1.6), zTop, 'fill="#ffffff" stroke="none"');
  });
  const huecosCorte = tramos.filter((t, i) => t.h === 0 && i > 0 && i < tramos.length - 1 && tramos[i - 1].h > 0 && tramos[i + 1].h > 0);
  huecosCorte.forEach(t => { s += rectSZ(t.s0, t.s1, Math.max(0, zTop + 1.6), zTop - h, 'fill="#ffffff" stroke="none"'); });
  s += `<line x1="${n1(X(s0))}" y1="${n1(Y(0))}" x2="${n1(X(s1))}" y2="${n1(Y(0))}" stroke="#5b4a2e" stroke-width="1.4"/>`;
  /* la losa */
  losa.forEach(t => { s += rectSZ(t.s0, t.s1, zTop, zTop - t.h, 'fill="url(#slHorm)" stroke="#2e3d4d" stroke-width="1.3"'); });
  /* pilotes, muros y pilares que corta el corte */
  const corta = (c, mitad) => Math.abs((enX ? c.y : c.x) - k.pos) <= mitad + 1e-6;
  ((m.subsuelo || {}).pilotes || []).filter(p => isFinite(+p.x) && corta({ x: +p.x, y: +p.y }, (+p.D || 0.6) / 2)).forEach((p, i) => {
    const c = enX ? +p.x : +p.y, r = (+p.D || 0.6) / 2, hl = cantoZona(G, +p.x, +p.y);
    s += rectSZ(c - r, c + r, zTop - hl, zFondo, 'fill="#e9e1f0" stroke="#7a4a8c" stroke-width="1.1" stroke-dasharray="5 3"');
  });
  (m.cargas.lineas || []).forEach((l, i) => {
    if (!(+l.hw > 0 || +l.t > 0)) return;
    const t = Math.max(+l.t || 0.25, 0.15);
    const paralelo = enX ? Math.abs(l.y1 - l.y0) < 1e-6 : Math.abs(l.x1 - l.x0) < 1e-6;
    if (paralelo) return;
    const a = enX ? [l.x0, l.y0, l.x1, l.y1] : [l.y0, l.x0, l.y1, l.x1];
    if ((a[1] - k.pos) * (a[3] - k.pos) > 1e-9) return;
    const u = Math.abs(a[3] - a[1]) > 1e-9 ? (k.pos - a[1]) / (a[3] - a[1]) : 0, c = a[0] + u * (a[2] - a[0]);
    s += rectSZ(c - t / 2, c + t / 2, zTop + 1.2, zTop, 'fill="#c3cad3" stroke="#2e3d4d" stroke-width="1"');
    s += texto(X(c), Y(zTop + 1.2) - 4, `M${i + 1}`, { tam: 9.5, anc: 'middle', color: '#2e3d4d', peso: 700 });
  });
  (m.cargas.pilares || []).forEach((p, i) => {
    if (!corta(p, (enX ? +p.by : +p.bx) / 2)) return;
    const c = enX ? +p.x : +p.y, b = enX ? +p.bx : +p.by;
    s += rectSZ(c - b / 2, c + b / 2, zTop + 1.4, zTop, 'fill="#9aa3ad" stroke="#2e3d4d" stroke-width="1"');
    s += texto(X(c), Y(zTop + 1.4) - 4, `P${i + 1}`, { tam: 10, anc: 'middle', color: '#1d2733', peso: 700 });
  });
  /* el agua */
  const nf = nfDe(m);
  if (isFinite(nf) && -nf > zFondo && -nf < zArriba) {
    s += `<line x1="${n1(X(s0))}" y1="${n1(Y(-nf))}" x2="${n1(X(s1))}" y2="${n1(Y(-nf))}" stroke="#2f7fd0" stroke-width="1.4" stroke-dasharray="7 4"/>`;
    s += texto(X(s0) + 5, Y(-nf) + 13, `NF ${f2(nf)} m`, { tam: 9.5, color: '#1f5f9f', peso: 600 });
  }
  /* las mallas y los refuerzos que cruza el corte */
  const ley = [];
  const grupos = new Map();
  if (R && R.arm && R.mat) {
    const mi = (R.arm.mallas || {}).inf || R.arm.base, ms = (R.arm.mallas || {}).sup || R.arm.base;
    const ri = R.mat.recInf / 1000, rs = R.mat.recSup / 1000;
    losa.forEach(t => {
      s += `<line x1="${n1(X(t.s0 + 0.05))}" y1="${n1(Y(zTop - t.h + ri))}" x2="${n1(X(t.s1 - 0.05))}" y2="${n1(Y(zTop - t.h + ri))}" stroke="#b0362b" stroke-width="1.6"/>`;
      s += `<line x1="${n1(X(t.s0 + 0.05))}" y1="${n1(Y(zTop - rs))}" x2="${n1(X(t.s1 - 0.05))}" y2="${n1(Y(zTop - rs))}" stroke="#2f5f96" stroke-width="1.6"/>`;
    });
    ley.push(['#2f5f96', `Superior: ${textoBarras(ms)}`], ['#b0362b', `Inferior: ${textoBarras(mi)}`]);
    (R.plano.zonas || []).forEach(zn => {
      const dentro = enX ? k.pos >= zn.y0 - 1e-6 && k.pos <= zn.y1 + 1e-6 : k.pos >= zn.x0 - 1e-6 && k.pos <= zn.x1 + 1e-6;
      if (!dentro) return;
      const sa = enX ? zn.x0 : zn.y0, sb = enX ? zn.x1 : zn.y1;
      /* a la altura de su capa en cada tramo de la losa, con el canto de ese tramo */
      let zRot = null;
      losa.forEach(t => {
        const ua = Math.max(sa, t.s0), ub = Math.min(sb, t.s1);
        if (!(ub > ua)) return;
        const zz = zn.cara === 'inf' ? zTop - t.h + ri + 0.04 : zTop - rs - 0.04;
        if (zRot === null) zRot = zz;
        s += `<line x1="${n1(X(ua))}" y1="${n1(Y(zz))}" x2="${n1(X(ub))}" y2="${n1(Y(zz))}" stroke="${zn.cara === 'inf' ? '#e07a2e' : '#2f8f6f'}" stroke-width="3.2" stroke-linecap="round"/>`;
      });
      if (zRot !== null) s += texto(X((sa + sb) / 2), Y(zRot) + (zn.cara === 'inf' ? 13 : -6), zn.id, { tam: 9, anc: 'middle', color: '#5a3a12', peso: 700 });
      /* los refuerzos iguales, en una sola línea de la leyenda */
      const clave = `Ø${zn.phi} c/${String(zn.s).replace('.', ',')} ${zn.cara === 'inf' ? 'abajo' : 'arriba'}`;
      const g = grupos.get(clave) || { color: zn.cara === 'inf' ? '#e07a2e' : '#2f8f6f', ids: [] };
      g.ids.push(zn.id); grupos.set(clave, g);
    });
  }
  grupos.forEach((g, clave) => ley.push([g.color, `${clave}: ${g.ids.length > 3 ? g.ids.slice(0, 3).join(', ') + '…' : g.ids.join(', ')}`]));
  /* cotas: canto, profundidad de la cara inferior y ancho */
  const cota = (x0, y0, x1, y1, t, lado) => {
    let c = `<line x1="${n1(x0)}" y1="${n1(y0)}" x2="${n1(x1)}" y2="${n1(y1)}" stroke="#2f5f96" stroke-width="0.9"/>`;
    const tick = (x, y) => `<line x1="${n1(x - 3)}" y1="${n1(y - 3)}" x2="${n1(x + 3)}" y2="${n1(y + 3)}" stroke="#2f5f96" stroke-width="1.2"/>`;
    c += tick(x0, y0) + tick(x1, y1);
    return c + texto((x0 + x1) / 2 + (lado === 'v' ? -5 : 0), (y0 + y1) / 2 + (lado === 'v' ? 4 : -5), t, { tam: 10, anc: lado === 'v' ? 'end' : 'middle', color: '#2f5f96', peso: 600 });
  };
  if (losa.length) {
    const L0 = losa[0], Lf = losa[losa.length - 1];
    s += cota(X(L0.s0) - 14, Y(zTop), X(L0.s0) - 14, Y(zTop - L0.h), `h ${f2(L0.h)}`, 'v');
    s += cota(X(L0.s0) - 58, Y(0), X(L0.s0) - 58, Y(zTop - h), `D ${f2(D)}`, 'v');
    s += cota(X(L0.s0), Y(zTop - hMax) + 44, X(Lf.s1), Y(zTop - hMax) + 44, `${f2(Lf.s1 - L0.s0)} m`);
    losa.filter(t => t.h > h + 1e-9).forEach(t => {
      s += texto(X((t.s0 + t.s1) / 2), Y(zTop - t.h) + 26, `h ${f2(t.h)}`, { tam: 9.5, anc: 'middle', color: '#1d2733', peso: 700 });
    });
  }
  /* leyenda */
  let ly = 48;
  ley.slice(0, 14).forEach(([color, t]) => {
    s += `<line x1="${W - der + 12}" y1="${ly - 4}" x2="${W - der + 30}" y2="${ly - 4}" stroke="${color}" stroke-width="3"/>`;
    s += texto(W - der + 34, ly, t, { tam: 9.5 });
    ly += 15;
  });
  /* y los estratos, con su trama */
  ly += 6;
  estratos.forEach((e, i) => {
    if (ly > A - 30) return;
    s += `<rect x="${W - der + 12}" y="${ly - 10}" width="18" height="11" fill="url(#${TR[i].id})" stroke="#8a96a3" stroke-width="0.6"/>`;
    s += texto(W - der + 34, ly, e.n || `Estrato ${i + 1}`, { tam: 9.5 });
    ly += 15;
  });
  if (o.titulo !== false) s += texto(izq, 20, `Sección transversal por ${enX ? 'y' : 'x'} = ${f2(k.pos)} m`, { tam: 12, peso: 700, color: '#1e3a32' });
  s += texto(W - 12, A - 10, 'A escala · cotas en m', { tam: 9, anc: 'end', color: '#7b8694' });
  return s + '</svg>';
}

/* canto en un punto: el de la última zona que lo contiene, o el general */
function cantoZona(G, x, y) {
  let hz = +G.h;
  for (const zn of G.zonas || []) {
    if (x > Math.min(zn.x0, zn.x1) && x < Math.max(zn.x0, zn.x1) && y > Math.min(zn.y0, zn.y1) && y < Math.max(zn.y0, zn.y1)) hz = +zn.h;
  }
  return hz;
}

/**
 * Corte por un eje: asiento, presión sobre el terreno y momentos, en tres bandas
 * con la misma abscisa, y los pilares que cruza.
 * @param {object} c  resultado de corte()
 */
export function corteLosa(m, R, c, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560;
  const izq = 78, der = 24, arr = 30, aba = 26, sep = 16;
  const bandas = [
    { t: 'Asiento (servicio)', u: 'mm', v: c.w, color: '#2f5f96', abajo: true },
    { t: 'Presión sobre el terreno (servicio)', u: 'kPa', v: c.p, color: '#c25a0a', abajo: true },
    { t: `Momento m${c.dir} de cálculo (y m${c.dir === 'x' ? 'y' : 'x'} en trazos)`, u: 'kN·m/m', v: c.m, v2: c.mp, color: '#7a2a8c' },
  ];
  const hb = (A - arr - aba - sep * (bandas.length - 1)) / bandas.length;
  const s0 = c.s[0], s1 = c.s[c.s.length - 1];
  const X = s => izq + (s - s0) / (s1 - s0) * (W - izq - der);
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  if (o.titulo !== false) s += texto(izq, 18, `Corte por ${c.dir === 'x' ? 'y' : 'x'} = ${f2(c.pos)} m`, { tam: 12, peso: 700, color: '#1e3a32' });
  /* pilares que cruza el corte */
  const cruza = (m.cargas.pilares || []).map((p, i) => ({ p, i })).filter(({ p }) => (c.dir === 'x'
    ? Math.abs(p.y - c.pos) <= p.by / 2 + 1e-6 : Math.abs(p.x - c.pos) <= p.bx / 2 + 1e-6));
  bandas.forEach((b, k) => {
    const y0 = arr + k * (hb + sep), y1 = y0 + hb;
    const vals = [...b.v, ...(b.v2 || [])].filter(v => v !== null && isFinite(v));
    if (!vals.length) return;
    let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
    if (hi - lo < 1e-9) hi = lo + 1;
    /* el asiento y la presión, hacia abajo, como se ven */
    const Y = v => (b.abajo ? y0 + (v - lo) / (hi - lo) * hb : y1 - (v - lo) / (hi - lo) * hb);
    s += `<rect x="${izq}" y="${n1(y0)}" width="${W - izq - der}" height="${n1(hb)}" fill="#fbfcfd" stroke="#d5dbe2" stroke-width="0.8"/>`;
    s += `<line x1="${izq}" y1="${n1(Y(0))}" x2="${W - der}" y2="${n1(Y(0))}" stroke="#9aa6b4" stroke-width="0.8"/>`;
    cruza.forEach(({ p, i }) => {
      const xp = X(c.dir === 'x' ? p.x : p.y);
      s += `<line x1="${n1(xp)}" y1="${n1(y0)}" x2="${n1(xp)}" y2="${n1(y1)}" stroke="#2e3d4d" stroke-width="0.8" stroke-dasharray="3 3"/>`;
      if (k === 0) s += texto(xp + 3, y0 + 11, `P${i + 1}`, { tam: 9.5, color: '#1d2733', peso: 700 });
    });
    const linea = (arr2, extra) => {
      let d = '', abierto = false;
      arr2.forEach((v, j) => {
        if (v === null || !isFinite(v)) { abierto = false; return; }
        d += `${abierto ? 'L' : 'M'}${n1(X(c.s[j]))} ${n1(Y(v))} `;
        abierto = true;
      });
      return `<path d="${d}" fill="none" stroke="${b.color}" stroke-width="1.8" ${extra || ''}/>`;
    };
    s += linea(b.v);
    if (b.v2) s += linea(b.v2, 'stroke-dasharray="5 3" stroke-opacity=".7"');
    /* máximo y escala */
    let iMax = -1;
    b.v.forEach((v, j) => { if (v !== null && (iMax < 0 || Math.abs(v) > Math.abs(b.v[iMax]))) iMax = j; });
    if (iMax >= 0) {
      s += `<circle cx="${n1(X(c.s[iMax]))}" cy="${n1(Y(b.v[iMax]))}" r="2.6" fill="${b.color}"/>`;
      s += texto(X(c.s[iMax]) + 5, Y(b.v[iMax]) + (b.abajo ? 13 : -5), f1(b.v[iMax]), { tam: 10, color: b.color, peso: 700 });
    }
    s += texto(izq - 6, y0 + 11, f1(b.abajo ? lo : hi), { tam: 9, anc: 'end', color: '#7b8694' });
    s += texto(izq - 6, y1, f1(b.abajo ? hi : lo), { tam: 9, anc: 'end', color: '#7b8694' });
    s += texto(izq + 6, y1 - 6, `${b.t} · ${b.u}`, { tam: 10, color: '#3b4a5c', peso: 600 });
  });
  s += texto(izq, A - 8, `${f2(s0)} m`, { tam: 9, color: '#7b8694' }) + texto(W - der, A - 8, `${f2(s1)} m`, { tam: 9, color: '#7b8694', anc: 'end' });
  return s + '</svg>';
}

/* ============================================================
   Tráfico
   ============================================================ */
const COLORES_VEH = ['#b0362b', '#2f5f96', '#1f7a4a', '#8a4fb0', '#c2700a', '#2a8a8a', '#7a5a2a', '#5a6a7a'];
export const colorVehiculo = i => COLORES_VEH[i % COLORES_VEH.length];

/**
 * Planta de un vehículo, con la marcha hacia la derecha: el gálibo, las huellas
 * a escala, la carga de cada eje (o de cada huella) y las cotas.
 */
export function dibujoVehiculo(v, o = {}) {
  const W = o.ancho || 300, A = o.alto || 190;
  const H = huellasDe(v), G = galiboDe(v), L = largoDe(v);
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  if (!H.length) return s + texto(W / 2, A / 2, 'Sin ruedas con carga', { tam: 11, anc: 'middle', color: '#7b8694' }) + '</svg>';
  /* x del vehículo hacia la derecha (delante), y hacia arriba (izquierda del conductor) */
  const xs = [-G.largo / 2, G.largo / 2, ...H.flatMap(h => [h.x - h.l / 2, h.x + h.l / 2])];
  const ys = [-G.ancho / 2, G.ancho / 2, ...H.flatMap(h => [h.y - h.b / 2, h.y + h.b / 2])];
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const esc = Math.min((W - 40) / Math.max(x1 - x0, 0.3), (A - 70) / Math.max(y1 - y0, 0.3));
  const ox = 20 + ((W - 40) - (x1 - x0) * esc) / 2, oy = 34 + ((A - 70) - (y1 - y0) * esc) / 2;
  const X = x => ox + (x - x0) * esc, Y = y => oy + (y1 - y) * esc;
  s += `<rect x="${n1(X(-G.largo / 2))}" y="${n1(Y(G.ancho / 2))}" width="${n1(G.largo * esc)}" height="${n1(G.ancho * esc)}" fill="#f2f4f7" stroke="#7b8694" stroke-dasharray="5 3" rx="3"/>`;
  /* la marcha */
  const ya = Y(G.ancho / 2) - 10;
  s += `<path d="M${n1(X(G.largo / 2) - 26)} ${n1(ya)} h22 m-6 -4 l6 4 l-6 4" stroke="#33404f" stroke-width="1.3" fill="none"/>`;
  s += texto(X(G.largo / 2) - 30, ya + 4, 'marcha', { tam: 9, anc: 'end', color: '#5b6775' });
  /* ejes: la línea entre ruedas y su carga */
  const porEje = new Map();
  H.forEach(h => { if (h.eje !== undefined) { if (!porEje.has(h.eje)) porEje.set(h.eje, []); porEje.get(h.eje).push(h); } });
  porEje.forEach(hs => {
    const ymin = Math.min(...hs.map(h => h.y)), ymax = Math.max(...hs.map(h => h.y));
    s += `<line x1="${n1(X(hs[0].x))}" y1="${n1(Y(ymax))}" x2="${n1(X(hs[0].x))}" y2="${n1(Y(ymin))}" stroke="#9aa6b4" stroke-width="2"/>`;
  });
  H.forEach(h => {
    s += `<rect x="${n1(X(h.x - h.l / 2))}" y="${n1(Y(h.y + h.b / 2))}" width="${n1(Math.max(h.l * esc, 2))}" height="${n1(Math.max(h.b * esc, 2))}" fill="#2e3d4d"/>`;
  });
  if (porEje.size) {
    [...porEje.values()].forEach(hs => {
      const P = hs.reduce((t, h) => t + h.P, 0);
      s += texto(X(hs[0].x), Y(y0) + 14, `${f1(P)} kN`, { tam: 9.5, anc: 'middle', color: '#1d2733', peso: 600 });
    });
  } else {
    H.forEach(h => { s += texto(X(h.x), Y(h.y - h.b / 2) + 11, f1(h.P), { tam: 9, anc: 'middle', color: '#1d2733', peso: 600 }); });
  }
  /* cota del largo */
  const yc = A - 10;
  s += `<line x1="${n1(X(-G.largo / 2))}" y1="${n1(yc)}" x2="${n1(X(G.largo / 2))}" y2="${n1(yc)}" stroke="#2f5f96" stroke-width="0.9"/>`;
  s += texto((X(-G.largo / 2) + X(G.largo / 2)) / 2, yc - 3, `${f2(Math.max(G.largo, L))} × ${f2(G.ancho)} m · ${f1(cargaTotal(v))} kN`,
    { tam: 9.5, anc: 'middle', color: '#2f5f96', peso: 600 });
  return s + '</svg>';
}

/* el gálibo y las huellas de un vehículo colocado en la planta */
function vehiculoEnPlanta(T, pos, color, rotulo) {
  let s = `<rect x="${n1(T.X(pos.x - pos.gx / 2))}" y="${n1(T.Y(pos.y + pos.gy / 2))}" width="${n1(pos.gx * T.s)}" height="${n1(pos.gy * T.s)}" fill="${color}" fill-opacity=".08" stroke="${color}" stroke-width="1.2" stroke-dasharray="5 3"/>`;
  (pos.huellas || []).forEach(h => {
    s += `<rect x="${n1(T.X(h.x - h.sx / 2))}" y="${n1(T.Y(h.y + h.sy / 2))}" width="${n1(Math.max(h.sx * T.s, 2.5))}" height="${n1(Math.max(h.sy * T.s, 2.5))}" fill="${color}"/>`;
  });
  if (rotulo) s += texto(T.X(pos.x + pos.gx / 2) + 3, T.Y(pos.y + pos.gy / 2) + 10, rotulo, { tam: 9.5, color, peso: 700 });
  return s;
}

/**
 * Planta del tráfico: las zonas de circulación y, con cálculo, cada vehículo en
 * las posiciones que mandan (momento abajo, momento arriba, presión sobre el
 * terreno y punzonamiento bajo las ruedas).
 */
export function traficoLosa(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560, G = plantaDe(m.geom);
  const caja = cajaLosa(G);
  const T = marco(caja, W, A, { izq: 50, der: 230, arr: 30, aba: 46 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += DEFS + `<defs><pattern id="circula" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">`
     + `<line x1="0" y1="0" x2="0" y2="8" stroke="#8cc3a0" stroke-width="2"/></pattern></defs>`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  const P = poligonoDe(G);
  const contornoP = () => P.map(v => `${n1(T.X(v.x))},${n1(T.Y(v.y))}`).join(' ');
  (G.partes || []).forEach(r => { s += rect(T, r, 'fill="#e4e9ef" stroke="none"'); });
  if (P) s += `<polygon points="${contornoP()}" fill="#e4e9ef" stroke="none"/>`;
  const tr = m.trafico || {};
  const zonas = (tr.zonas || []).filter(z => +z.bx > 0 && +z.by > 0);
  zonas.forEach((z, i) => {
    const r = { x0: +z.x - +z.bx / 2, x1: +z.x + +z.bx / 2, y0: +z.y - +z.by / 2, y1: +z.y + +z.by / 2 };
    s += rect(T, r, 'fill="url(#circula)" fill-opacity=".7" stroke="#1f7a4a" stroke-width="1" stroke-dasharray="6 3"');
    s += texto(T.X(r.x0) + 4, T.Y(r.y1) + 12, `C${i + 1}`, { tam: 10, color: '#1f5a3a', peso: 700 });
  });
  (G.huecos || []).forEach(r => { s += rect(T, r, 'fill="#ffffff" stroke="#7b8694" stroke-dasharray="3 2"'); });
  (G.partes || []).forEach(r => { s += rect(T, r, 'fill="none" stroke="#1d2733" stroke-width="1.4"'); });
  if (P) s += `<polygon points="${contornoP()}" fill="none" stroke="#1d2733" stroke-width="1.4"/>`;
  s += cargas(m, T, { rotulos: false });
  s += cotas(caja, T);
  /* leyenda y posiciones */
  const lx = W - 220;
  let ly = 48;
  s += texto(lx, ly - 18, 'Posiciones que mandan', { tam: 11.5, peso: 700, color: '#1e3a32' });
  const TR = R && R.trafico;
  if (!TR) {
    s += texto(lx, ly, zonas.length ? 'Circulan por las zonas C' : 'Circulan por toda la losa', { tam: 10, color: '#33404f' });
    s += texto(lx, ly + 16, 'Calcula para ver las posiciones', { tam: 10, color: '#7b8694' });
  } else {
    const QUE = ['abajo', 'arriba', 'p', 'punz'];
    TR.vehiculos.forEach((vh, vi) => {
      const col = colorVehiculo(vi);
      s += `<rect x="${lx}" y="${ly - 9}" width="12" height="10" fill="${col}"/>`;
      const nom = vh.nombre.length > 34 ? vh.nombre.slice(0, 33) + '…' : vh.nombre;
      s += texto(lx + 17, ly, `${vi + 1} · ${nom}`, { tam: 9.5, peso: 600 });
      ly += 14;
      if (vh.sinSitio) { s += texto(lx + 17, ly, 'no cabe en la losa', { tam: 9, color: '#b0362b' }); ly += 16; return; }
      s += texto(lx + 17, ly, `${vh.posiciones} posiciones calculadas`, { tam: 9, color: '#5b6775' });
      ly += 16;
      QUE.forEach((k, qi) => {
        const c = vh.criticas[k];
        if (!c || (o.solo && o.solo !== k)) return;
        s += vehiculoEnPlanta(T, c, col, `${vi + 1}${'abcd'[qi]}`);
      });
    });
    ly += 4;
    s += texto(lx, ly, 'a momento abajo · b momento arriba', { tam: 9, color: '#5b6775' });
    s += texto(lx, ly + 13, 'c presión · d punzonamiento', { tam: 9, color: '#5b6775' });
  }
  if (o.titulo !== false) s += texto(50, 20, 'Tráfico rodado: zonas de circulación y posiciones pésimas de cada vehículo', { tam: 12, peso: 700, color: '#1e3a32' });
  return s + '</svg>';
}
