/* ============================================================
   HINCA Suite · Zapatas · Dibujos
   ------------------------------------------------------------
   Sección (estratos, agua, relleno, zapata y pilar, cargas,
   tensiones bajo la base y profundidad de influencia del asiento),
   planta (mapa de presiones, área equivalente B* × L*, resultante
   y asientos) y plano de armado, como cadenas SVG para el lienzo
   y la nota de cálculo.
   ============================================================ */
import { COLOR_GRAN, COLOR_COH } from '../dibujo.js';
import { textoBarras } from '../../core/muro/seccion.js';
import { geometriaZapata } from '../../core/zapata/calculo.js';
import { nfDe } from '../../core/agua.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = v => v.toFixed(1);

const HORMIGON = '#c9d1d9', ARISTA = '#4a5a6a', AGUA = '#2a7fb8', ACERO = '#b0362b', COTA = '#2f5f96';

function colores(estratos) {
  let iG = 0, iC = 0;
  return estratos.map(s => s.color || (s.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length] : COLOR_GRAN[iG++ % COLOR_GRAN.length]));
}

/* mundo (x a la derecha, y hacia arriba) → lienzo */
function marco(x0, x1, y0, y1, W, A, m) {
  const e = Math.min((W - m.izq - m.der) / (x1 - x0), (A - m.arr - m.aba) / (y1 - y0));
  const ancho = (x1 - x0) * e, alto = (y1 - y0) * e;
  const ox = m.izq + (W - m.izq - m.der - ancho) / 2, oy = m.arr + (A - m.arr - m.aba - alto) / 2;
  return { esc: e, X: x => ox + (x - x0) * e, Y: y => oy + (y1 - y) * e };
}
const linea = (a, b, c, d, color, w = 1, extra = '') =>
  `<line x1="${n1(a)}" y1="${n1(b)}" x2="${n1(c)}" y2="${n1(d)}" stroke="${color}" stroke-width="${w}" ${extra}/>`;
const texto = (x, y, t, o = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" font-size="${o.tam || 11}" fill="${o.color || '#33404f'}"`
  + ` text-anchor="${o.anc || 'start'}" font-weight="${o.peso || 400}"${o.rot ? ` transform="rotate(${o.rot} ${n1(x)} ${n1(y)})"` : ''}>${esc(t)}</text>`;
const rect = (x, y, w, h, fill, stroke = 'none', sw = 1, extra = '') =>
  `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(w, 0))}" height="${n1(Math.max(h, 0))}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" ${extra}/>`;
const poli = (pts, fill, stroke = 'none', w = 1, extra = '') =>
  `<polygon points="${pts.map(p => n1(p[0]) + ',' + n1(p[1])).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const flecha = (x1, y1, x2, y2, color, w = 2) => {
  const a = Math.atan2(y2 - y1, x2 - x1), l = 8;
  return linea(x1, y1, x2, y2, color, w)
    + `<path d="M${n1(x2)} ${n1(y2)} L${n1(x2 - l * Math.cos(a - 0.4))} ${n1(y2 - l * Math.sin(a - 0.4))} L${n1(x2 - l * Math.cos(a + 0.4))} ${n1(y2 - l * Math.sin(a + 0.4))} z" fill="${color}"/>`;
};
function cota(x1, y1, x2, y2, t, lado = 1) {
  let s = linea(x1, y1, x2, y2, COTA, 1);
  if (Math.abs(x1 - x2) < 0.5) {
    s += linea(x1 - 4, y1, x1 + 4, y1, COTA) + linea(x2 - 4, y2, x2 + 4, y2, COTA);
    s += texto(x1 + 6 * lado, (y1 + y2) / 2 + 4, t, { tam: 10.5, peso: 600, color: COTA, anc: lado > 0 ? 'start' : 'end' });
  } else {
    s += linea(x1, y1 - 4, x1, y1 + 4, COTA) + linea(x2, y2 - 4, x2, y2 + 4, COTA);
    s += texto((x1 + x2) / 2, y1 + 14 * lado, t, { tam: 10.5, peso: 600, color: COTA, anc: 'middle' });
  }
  return s;
}
const vacio = (W, A, t) => `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg"><text x="${W / 2}" y="${A / 2}" text-anchor="middle" fill="#5d6a7a" font-family="Segoe UI, sans-serif">${esc(t)}</text></svg>`;
const cab = (W, A) => `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif"><rect width="${W}" height="${A}" fill="#ffffff"/>`;

/* El caso pésimo para el terreno, para los dibujos. */
export function casoPesimo(R) {
  if (!R || !R.V || !R.V.casos.length) return null;
  return R.V.casos.reduce((a, b) => (b.peorH.util > a.peorH.util ? b : a));
}

/* ======================= sección ======================= */
export function seccionZapata(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 540;
  const g = R && R.geom ? R.geom : m.geom;
  const d = geometriaZapata(g);
  if (!(d.B > 0) || !(d.h > 0)) return vacio(W, A, 'Faltan las dimensiones de la zapata.');
  const Hinf = R && R.as ? R.as.H : 1.5 * d.B;
  const yFondo = -(d.D + Math.max(Hinf, 1.2 * d.B) + 0.3);
  const xa = -Math.max(d.B * 1.25, d.B / 2 + 1.6), xb = -xa;
  const yTop = Math.max(0.9, 0.35 * d.D + 0.6);
  const T = marco(xa, xb, yFondo, yTop, W, A, { izq: 150, der: 110, arr: 62, aba: 26 });
  let s = cab(W, A);
  /* estratos */
  const col = colores(m.estratos);
  let z = 0;
  m.estratos.forEach((st, i) => {
    const z1 = i === m.estratos.length - 1 ? -yFondo : z + (+st.e || 0);
    if (z < -yFondo) {
      const y0 = T.Y(-z), y1 = T.Y(-Math.min(z1, -yFondo));
      s += rect(T.X(xa), y0, T.X(xb) - T.X(xa), y1 - y0, col[i]);
      s += linea(T.X(xa), y0, T.X(xb), y0, '#8a7d63', 0.6);
      s += texto(T.X(xa) - 8, (y0 + y1) / 2, st.n, { tam: 10, anc: 'end', color: '#4f4636' });
      s += texto(T.X(xa) - 8, (y0 + y1) / 2 + 13, `φ′ ${f1(+st.phi)}° · γ ${f1(+st.g)}` + (st.dr === 'coh' && +st.cu > 0 ? ` · cu ${f1(+st.cu)}` : ''),
        { tam: 8.5, anc: 'end', color: '#8a7d63' });
    }
    z = z1;
  });
  s += linea(T.X(xa), T.Y(0), T.X(xb), T.Y(0), '#4f4636', 1.4);
  /* agua */
  const nf = nfDe(m);
  if (nf < -yFondo) {
    s += linea(T.X(xa), T.Y(-nf), T.X(xb), T.Y(-nf), AGUA, 1.2, 'stroke-dasharray="7 4"');
    s += texto(T.X(xb) - 4, T.Y(-nf) - 4, `NF ${f2(nf)} m`, { tam: 9.5, anc: 'end', color: AGUA });
  }
  /* zanja con el relleno y la zapata con el pilar */
  const yb = -d.D, ys = -d.D + d.h;
  s += rect(T.X(-d.B / 2), T.Y(0), d.B * T.esc, (d.D - d.h) * T.esc, 'rgba(160,140,100,.25)', '#8a7d63', 0.6, 'stroke-dasharray="3 3"');
  s += rect(T.X(-d.B / 2), T.Y(ys), d.B * T.esc, d.h * T.esc, HORMIGON, ARISTA, 1.3);
  const yPil = yTop - 0.15;
  s += rect(T.X(-d.cx / 2), T.Y(yPil), d.cx * T.esc, (yPil - ys) * T.esc, HORMIGON, ARISTA, 1.2);
  /* cargas */
  const c = casoPesimo(R);
  if (c) {
    const r = c.conQ;
    s += flecha(T.X(0), T.Y(yPil) - 46, T.X(0), T.Y(yPil) - 4, '#9c3d2e', 2.2);
    s += texto(T.X(0) + 8, T.Y(yPil) - 32, `N = ${f1(r.Nc)} kN${d.corrida ? '/m' : ''}`, { tam: 10, color: '#9c3d2e', peso: 600 });
    if (Math.abs(r.Hx) > 1e-6) {
      const sg = Math.sign(r.Hx);
      s += flecha(T.X(0) - sg * 44, T.Y(ys) - 3, T.X(0) - sg * 4, T.Y(ys) - 3, '#9c3d2e', 2);
    }
    /* tensiones bajo la base, en la sección y = 0 */
    const Tc = c.peorH.T;
    if (Tc.ok) {
      const kx = 0.12 * (-yFondo) * T.esc / Math.max(Tc.smax, 1);
      const pts = [[T.X(-d.B / 2), T.Y(yb)]];
      for (let i = 0; i <= 40; i++) {
        const x = -d.B / 2 + d.B * i / 40;
        pts.push([T.X(x), T.Y(yb) + Tc.sigma(x, 0) * kx]);
      }
      pts.push([T.X(d.B / 2), T.Y(yb)]);
      s += poli(pts, 'rgba(126,155,110,.45)', '#5d7a4f', 0.8);
      s += texto(T.X(-d.B / 2), T.Y(yb) + Tc.sigma(-d.B / 2, 0) * kx + 13, `${f1(Tc.sigma(-d.B / 2, 0))} kPa`, { tam: 9.5, anc: 'end', color: '#3f5a33' });
      s += texto(T.X(d.B / 2), T.Y(yb) + Tc.sigma(d.B / 2, 0) * kx + 13, `${f1(Tc.sigma(d.B / 2, 0))} kPa`, { tam: 9.5, color: '#3f5a33' });
    }
  }
  /* profundidad de influencia del asiento */
  if (R && R.as) {
    const yH = yb - R.as.H;
    s += linea(T.X(-d.B / 2 - 0.6), T.Y(yH), T.X(d.B / 2 + 0.6), T.Y(yH), '#7b5ea7', 1.2, 'stroke-dasharray="6 3"');
    s += texto(T.X(d.B / 2 + 0.6) + 4, T.Y(yH) + 4, `influencia del asiento · ${f2(R.as.H)} m`, { tam: 9.5, color: '#7b5ea7' });
  }
  /* cotas */
  s += cota(T.X(-d.B / 2), T.Y(yb) + (c ? 0.13 * (-yFondo) * T.esc + 22 : 20), T.X(d.B / 2), T.Y(yb) + (c ? 0.13 * (-yFondo) * T.esc + 22 : 20), `B = ${f2(d.B)} m`);
  s += cota(T.X(d.B / 2) + 26, T.Y(ys), T.X(d.B / 2) + 26, T.Y(yb), `h = ${f2(d.h)} m`);
  s += cota(T.X(-d.B / 2) - 26, T.Y(0), T.X(-d.B / 2) - 26, T.Y(yb), `D = ${f2(d.D)} m`, -1);
  s += '</svg>';
  return s;
}

/* ======================= planta ======================= */
export function plantaZapata(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 540;
  const g = R && R.geom ? R.geom : m.geom;
  const d = geometriaZapata(g);
  if (!(d.B > 0)) return vacio(W, A, 'Faltan las dimensiones de la zapata.');
  const Lv = d.corrida ? Math.max(1.6 * d.B, 2) : d.L;
  const mx = 0.25 * Math.max(d.B, Lv) + 0.3;
  const T = marco(-d.B / 2 - mx, d.B / 2 + mx, -Lv / 2 - mx, Lv / 2 + mx, W - 260, A, { izq: 30, der: 30, arr: 30, aba: 30 });
  let s = cab(W, A);
  const c = casoPesimo(R);
  /* mapa de presiones */
  if (c && c.peorH.T.ok) {
    const Tc = c.peorH.T, n = 30;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = -d.B / 2 + (i + 0.5) * d.B / n, y = -Lv / 2 + (j + 0.5) * Lv / n;
        const q = Tc.sigma(x, d.corrida ? 0 : y), t = Math.min(q / Math.max(Tc.smax, 1), 1);
        const fill = q <= 0 ? '#ffffff' : `rgb(${Math.round(255 - 60 * t)},${Math.round(236 - 120 * t)},${Math.round(200 - 170 * t)})`;
        s += rect(T.X(-d.B / 2 + i * d.B / n), T.Y(-Lv / 2 + (j + 1) * Lv / n), d.B / n * T.esc + 0.6, Lv / n * T.esc + 0.6, fill);
      }
    }
  } else {
    s += rect(T.X(-d.B / 2), T.Y(Lv / 2), d.B * T.esc, Lv * T.esc, '#eef1f4');
  }
  s += rect(T.X(-d.B / 2), T.Y(Lv / 2), d.B * T.esc, Lv * T.esc, 'none', ARISTA, 1.4, d.corrida ? 'stroke-dasharray="0"' : '');
  /* pilar o muro */
  if (d.corrida) s += rect(T.X(-d.cx / 2), T.Y(Lv / 2), d.cx * T.esc, Lv * T.esc, HORMIGON, ARISTA, 1);
  else s += rect(T.X(-d.cx / 2), T.Y(d.cy / 2), d.cx * T.esc, d.cy * T.esc, HORMIGON, ARISTA, 1.1);
  /* área equivalente y resultante */
  if (c && c.peorH.T.ok) {
    const r = c.peorH.r;
    const Bs = d.B - 2 * Math.abs(r.ex), Ls = d.corrida ? Lv : d.L - 2 * Math.abs(r.ey);
    const cxE = Math.sign(r.ex) * (d.B - Bs) / 2, cyE = d.corrida ? 0 : Math.sign(r.ey) * (d.L - Ls) / 2;
    s += rect(T.X(cxE - Bs / 2), T.Y(cyE + Ls / 2), Bs * T.esc, Ls * T.esc, 'none', '#9c3d2e', 1.2, 'stroke-dasharray="6 4"');
    s += `<circle cx="${n1(T.X(r.ex))}" cy="${n1(T.Y(d.corrida ? 0 : r.ey))}" r="4.5" fill="#9c3d2e"/>`;
    s += texto(T.X(r.ex) + 8, T.Y(d.corrida ? 0 : r.ey) - 6, 'R', { tam: 10, peso: 700, color: '#9c3d2e' });
  }
  /* asientos */
  if (R && R.as) {
    R.as.puntos.forEach(p => {
      const X = T.X(p.x), Y = T.Y(p.y);
      s += `<circle cx="${n1(X)}" cy="${n1(Y)}" r="3" fill="#7b5ea7"/>`;
      /* rótulo hacia dentro de la zapata, para no pisar las cotas ni la resultante */
      const o = { 'borde x+': [-6, -6, 'end'], 'borde x−': [6, -6, 'start'], 'borde y+': [6, 15, 'start'],
                  'borde y−': [6, -7, 'start'], centro: [0, 20, 'middle'] }[p.nombre] || [6, 15, 'start'];
      s += texto(X + o[0], Y + o[1], `${f1(p.s * 1000)} mm`, { tam: 9.5, color: '#5a3f86', peso: 600, anc: o[2] });
    });
  }
  /* ejes y cotas */
  s += flecha(T.X(-d.B / 2 - mx * 0.8), T.Y(-Lv / 2 - mx * 0.8), T.X(-d.B / 2 - mx * 0.8) + 34, T.Y(-Lv / 2 - mx * 0.8), '#5d6a7a', 1.2);
  s += texto(T.X(-d.B / 2 - mx * 0.8) + 38, T.Y(-Lv / 2 - mx * 0.8) + 4, 'x', { tam: 10, color: '#5d6a7a' });
  if (!d.corrida) {
    s += flecha(T.X(-d.B / 2 - mx * 0.8), T.Y(-Lv / 2 - mx * 0.8), T.X(-d.B / 2 - mx * 0.8), T.Y(-Lv / 2 - mx * 0.8) - 34, '#5d6a7a', 1.2);
    s += texto(T.X(-d.B / 2 - mx * 0.8) - 4, T.Y(-Lv / 2 - mx * 0.8) - 38, 'y', { tam: 10, color: '#5d6a7a' });
  }
  s += cota(T.X(-d.B / 2), T.Y(Lv / 2) - 22, T.X(d.B / 2), T.Y(Lv / 2) - 22, `B = ${f2(d.B)} m`, -1);
  if (!d.corrida) s += cota(T.X(d.B / 2) + 22, T.Y(Lv / 2), T.X(d.B / 2) + 22, T.Y(-Lv / 2), `L = ${f2(d.L)} m`);
  /* leyenda */
  const xl = W - 240;
  let yl = 40;
  s += texto(xl, yl, d.corrida ? 'ZAPATA CORRIDA' : 'ZAPATA AISLADA', { tam: 12, peso: 700, color: '#1e3a32' });
  yl += 20;
  const filas = [`B${d.corrida ? '' : ' × L'} = ${f2(d.B)}${d.corrida ? '' : ' × ' + f2(d.L)} m · h = ${f2(d.h)} m`,
    `${d.corrida ? 'Muro' : 'Pilar'} ${f2(d.cx)}${d.corrida ? '' : ' × ' + f2(d.cy)} m · base a ${f2(d.D)} m`];
  if (c && c.peorH.T.ok) {
    filas.push(`σmáx ${f1(c.peorH.T.smax)} · σmed ${f1(c.peorH.T.smed)} kPa`);
    filas.push(`contacto ${f1(100 * c.peorH.T.contacto)} % de la base`);
  }
  if (R && R.as) filas.push(`asiento característico ${f1(R.as.sChar * 1000)} mm`);
  filas.forEach(t => { s += texto(xl, yl, t, { tam: 10, color: '#33404f' }); yl += 16; });
  yl += 8;
  s += rect(xl, yl - 9, 14, 10, 'rgb(195,116,30)') + texto(xl + 20, yl, 'presión de contacto (caso pésimo)', { tam: 9.5, color: '#5d6a7a' }); yl += 16;
  s += rect(xl, yl - 9, 14, 10, 'none', '#9c3d2e', 1.2, 'stroke-dasharray="4 3"') + texto(xl + 20, yl, 'área equivalente B* × L*', { tam: 9.5, color: '#5d6a7a' }); yl += 16;
  s += `<circle cx="${xl + 7}" cy="${yl - 4}" r="3" fill="#7b5ea7"/>` + texto(xl + 20, yl, 'asientos (casi permanente)', { tam: 9.5, color: '#5d6a7a' });
  s += '</svg>';
  return s;
}

/* ======================= plano de armado ======================= */
export function armadoZapata(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 540;
  if (!R || !R.arm || !R.arm.barrasX) return vacio(W, A, 'No hay armado que dibujar.');
  const d = R.dims, a = R.arm, rec = a.mat.rec / 1000;
  const bx = a.barrasX, by = a.barrasY;
  /* sección por x (arriba) y planta (abajo) */
  const Lv = d.corrida ? Math.max(1.2 * d.B, 1.5) : d.L;
  const altoSec = d.h + 0.6;
  const T = marco(-d.B / 2 - 0.4, d.B / 2 + 0.4, -Lv - 0.5, altoSec, W - 300, A, { izq: 40, der: 30, arr: 20, aba: 20 });
  let s = cab(W, A);
  /* sección: zapata de y = 0 a h, pilar arriba */
  s += rect(T.X(-d.B / 2), T.Y(d.h), d.B * T.esc, d.h * T.esc, HORMIGON, ARISTA, 1.3);
  s += rect(T.X(-d.cx / 2), T.Y(altoSec), d.cx * T.esc, (altoSec - d.h) * T.esc, HORMIGON, ARISTA, 1.1);
  const px = mm => Math.max(mm / 1000 * T.esc, 1.6);
  const yb = rec + bx.phi / 2000, pata = Math.max(Math.min(d.h - 2 * rec, 12 * bx.phi / 1000), 0.10);
  s += `<polyline points="${[[-d.B / 2 + rec, yb + pata], [-d.B / 2 + rec, yb], [d.B / 2 - rec, yb], [d.B / 2 - rec, yb + pata]]
    .map(([x, y]) => n1(T.X(x)) + ',' + n1(T.Y(y))).join(' ')}" fill="none" stroke="${ACERO}" stroke-width="${n1(px(bx.phi))}" stroke-linejoin="round"/>`;
  const yy = rec + bx.phi / 1000 + by.phi / 2000;
  for (let x = -d.B / 2 + rec + 0.03; x <= d.B / 2 - rec; x += by.s / 100) {
    s += `<circle cx="${n1(T.X(x))}" cy="${n1(T.Y(yy))}" r="${n1(Math.max(px(by.phi) / 2 + 0.5, 2))}" fill="${ACERO}"/>`;
  }
  s += texto(T.X(-d.B / 2), T.Y(altoSec) + 4, 'Sección por el eje x', { tam: 10.5, peso: 600, color: '#1e3a32' });
  /* planta con la parrilla */
  const y0 = -0.4;
  const Y = y => T.Y(y0 - Lv / 2 + y);
  s += rect(T.X(-d.B / 2), Y(Lv / 2), d.B * T.esc, Lv * T.esc, '#f4f6f8', ARISTA, 1.2);
  for (let y = -Lv / 2 + rec + 0.03; y <= Lv / 2 - rec; y += bx.s / 100) s += linea(T.X(-d.B / 2 + rec), Y(y), T.X(d.B / 2 - rec), Y(y), ACERO, 1.1);
  for (let x = -d.B / 2 + rec + 0.03; x <= d.B / 2 - rec; x += by.s / 100) s += linea(T.X(x), Y(Lv / 2 - rec), T.X(x), Y(-Lv / 2 + rec), '#c4675d', 0.9);
  if (d.corrida) s += rect(T.X(-d.cx / 2), Y(Lv / 2), d.cx * T.esc, Lv * T.esc, 'rgba(201,209,217,.85)', ARISTA, 1);
  else s += rect(T.X(-d.cx / 2), Y(d.cy / 2), d.cx * T.esc, d.cy * T.esc, 'rgba(201,209,217,.9)', ARISTA, 1);
  s += texto(T.X(-d.B / 2), Y(Lv / 2) - 6, 'Planta · parrilla inferior', { tam: 10.5, peso: 600, color: '#1e3a32' });
  /* leyenda */
  const xl = W - 285;
  let yl = 40;
  s += texto(xl, yl, 'ARMADO', { tam: 12, peso: 700, color: '#1e3a32' }); yl += 22;
  const lin = (t1, t2) => { s += texto(xl, yl, t1, { tam: 10.5, peso: 600 }); s += texto(xl, yl + 14, t2, { tam: 9.5, color: '#5d6a7a' }); yl += 34; };
  lin(d.corrida ? 'Transversal, inferior' : 'Inferior en x', `${textoBarras(bx)} · patillas en los extremos`);
  lin(d.corrida ? 'Reparto, inferior' : 'Inferior en y', `${textoBarras(by)}${d.corrida ? ' · longitudinal' : ' · patillas en los extremos'}`);
  lin('Cálculo', a.rigida ? 'zapata rígida · bielas y tirantes (CE 58.4.1)' : 'zapata flexible · flexión en S1 (CE 58.4.2)');
  s += texto(xl, yl, `Recubrimiento ${f1(a.mat.rec)} mm · ${a.mat.H.nom} · ${a.mat.A.id}`, { tam: 9.5, color: '#5d6a7a' }); yl += 16;
  s += texto(xl, yl, `Anclaje con patilla: ${f1(a.X.lb * 1000)} mm${a.Y ? ' · ' + f1(a.Y.lb * 1000) + ' mm' : ''}`, { tam: 9.5, color: '#5d6a7a' });
  s += '</svg>';
  return s;
}
