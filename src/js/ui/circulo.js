/* ============================================================
   HINCA Suite · Estabilidad global de la pantalla
   ------------------------------------------------------------
   El círculo pésimo de Bishop a escala sobre la sección: los
   estratos a los dos lados, la pantalla con su empotramiento, los
   tirantes con su longitud libre y su bulbo, y el agua. Como en el
   resto de dibujos, el terreno retenido a la izquierda y la
   excavación a la derecha.
   ============================================================ */
import { alturaTerreno } from '../core/calculo.js';
import { COLOR_GRAN, COLOR_COH } from './dibujo.js';
import { abajo, textoFS } from '../core/formato.js';

const f2 = x => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '—');
const n1 = v => v.toFixed(1);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const linea = (a, b, c, d, color, w = 1, extra = '') =>
  `<line x1="${n1(a)}" y1="${n1(b)}" x2="${n1(c)}" y2="${n1(d)}" stroke="${color}" stroke-width="${w}" ${extra}/>`;
const texto = (x, y, t, o = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" font-size="${o.tam || 11}" fill="${o.color || '#33404f'}"`
  + ` text-anchor="${o.anc || 'start'}" font-weight="${o.peso || 400}">${esc(t)}</text>`;
const AGUA = '#2a7fb8', ARCO = '#e0662a';

/**
 * @param {object} m  modelo
 * @param {object} R  resultado del cálculo de la hinca (R.glob.crit)
 * @returns {string} SVG, o cadena vacía si no hay círculo
 */
export function circuloPantalla(m, R, o = {}) {
  const c = R && R.glob && R.glob.crit;
  if (!c || !R.gob) return '';
  const W = o.ancho || 900, A = o.alto || 520;
  const H = R.inp.H, D = R.D != null ? R.D : R.gob.tab.D, L = H + D;
  const Tt = R.inp.terreno;
  const tir = (R.tirantes && R.tirantes.lista) || [];
  const rad = g => g * Math.PI / 180;
  const yArc = x => c.yc - Math.sqrt(Math.max(c.R * c.R - (x - c.xc) ** 2, 0));
  /* el marco: el arco, la pantalla y los tirantes enteros */
  const xTir = Math.min(0, ...tir.map(t => -(t.Lw + t.Lb) * Math.cos(rad(t.beta))));
  const x0 = Math.min(c.x1, xTir, -0.6 * L) - 0.6;
  const x1 = Math.max(c.x2, 0.6 * L) + 0.6;
  const yMin = Math.min(c.yc - c.R, -L) - 0.6;
  const yTop = Math.max(0, alturaTerreno(Tt, -x0)) + 0.4;
  const conCentro = c.yc + 0.5 <= yTop + 0.8 * L;
  const y1 = conCentro ? Math.max(yTop, c.yc + 0.5) : yTop;
  const m0 = { izq: 20, der: 20, arr: 18, aba: 18 };
  const e = Math.min((W - m0.izq - m0.der) / (x1 - x0), (A - m0.arr - m0.aba) / (y1 - yMin));
  const ox = m0.izq + (W - m0.izq - m0.der - (x1 - x0) * e) / 2, oy = m0.arr + (A - m0.arr - m0.aba - (y1 - yMin) * e) / 2;
  const X = x => ox + (x - x0) * e, Y = y => oy + (y1 - y) * e;

  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  /* estratos: detrás desde la coronación, delante solo bajo el fondo */
  let z = 0, iG = 0, iC = 0;
  const estr = R.estratos || [];
  estr.forEach((Lx, i) => {
    const color = Lx.color || (Lx.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length] : COLOR_GRAN[iG++ % COLOR_GRAN.length]);
    const za = z, zb = i === estr.length - 1 ? -yMin : z + (+Lx.e || 0);
    z += +Lx.e || 0;
    if (za >= -yMin) return;
    s += `<rect x="${n1(X(x0))}" y="${n1(Y(-za))}" width="${n1(X(0) - X(x0))}" height="${n1(Y(-zb) - Y(-za))}" fill="${color}" stroke="#9c8f76" stroke-width=".5"/>`;
    const zf = Math.max(za, H);
    if (zb > zf) s += `<rect x="${n1(X(0))}" y="${n1(Y(-zf))}" width="${n1(X(x1) - X(0))}" height="${n1(Y(-zb) - Y(-zf))}" fill="${color}" stroke="#9c8f76" stroke-width=".5"/>`;
    if (Y(-zb) - Y(-za) > 16) s += texto(X(x0) + 6, Y(-za) + 14, Lx.n || 'Estrato ' + (i + 1), { tam: 10, color: '#5b5141' });
    if (i === 0 && yTop > 0.45) {
      /* el terreno que asoma sobre la coronación */
      const pts = [`${n1(X(0))},${n1(Y(0))}`];
      for (let k = 0; k <= 60; k++) { const x = -(-x0) * k / 60; pts.push(`${n1(X(x))},${n1(Y(alturaTerreno(Tt, -x)))}`); }
      pts.push(`${n1(X(x0))},${n1(Y(0))}`);
      s += `<polygon points="${pts.join(' ')}" fill="${color}" stroke="#9c8f76" stroke-width=".5"/>`;
    }
  });
  /* superficie del terreno */
  {
    const pts = [];
    for (let k = 0; k <= 60; k++) { const x = x0 * (1 - k / 60); pts.push(`${n1(X(x))},${n1(Y(alturaTerreno(Tt, -x)))}`); }
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#6b5f49" stroke-width="1.6"/>`;
    s += linea(X(0), Y(-H), X(x1), Y(-H), '#6b5f49', 1.6);
  }
  /* agua */
  const nfT = +R.inp.nfT, zwI = H + +R.inp.nfI;
  if (nfT < -yMin) s += linea(X(x0), Y(-nfT), X(0), Y(-nfT), AGUA, 1.3, 'stroke-dasharray="7 4"');
  if (zwI < -yMin && +R.inp.nfI >= 0) s += linea(X(0), Y(-zwI), X(x1), Y(-zwI), AGUA, 1.3, 'stroke-dasharray="7 4"');
  /* tirantes: longitud libre fina, bulbo grueso */
  tir.forEach(t => {
    const cb = Math.cos(rad(t.beta)), sb = Math.sin(rad(t.beta));
    const p = s1 => [X(-s1 * cb), Y(-(t.z + s1 * sb))];
    const [ax, ay] = p(0), [bx, by] = p(t.Lw), [cx, cy] = p(t.Lw + t.Lb);
    s += linea(ax, ay, bx, by, '#5b4e7a', 1.2) + linea(bx, by, cx, cy, '#5b4e7a', 4, 'stroke-linecap="round"');
  });
  /* la pantalla */
  s += linea(X(0), Y(0), X(0), Y(-L), '#6b2d6b', 4);
  s += texto(X(0) + 7, Y(-H / 2), `H = ${f2(H)} m`, { tam: 10, color: '#2f5f96', peso: 600 });
  s += texto(X(0) + 7, Y(-(H + D / 2)) + 4, `D = ${f2(D)} m`, { tam: 10, color: '#2f5f96', peso: 600 });
  /* el círculo */
  if (conCentro) {
    const Xc = X(c.xc), Yc = Y(c.yc);
    s += linea(Xc, Yc, X(c.x1), Y(yArc(c.x1)), ARCO, 0.9, 'stroke-dasharray="5 4"');
    s += linea(Xc, Yc, X(c.x2), Y(yArc(c.x2)), ARCO, 0.9, 'stroke-dasharray="5 4"');
    s += linea(Xc - 6, Yc, Xc + 6, Yc, ARCO, 1.6) + linea(Xc, Yc - 6, Xc, Yc + 6, ARCO, 1.6);
    s += texto(Xc + 9, Yc - 6, `R = ${f2(c.R)} m`, { tam: 10, color: '#a5481c' });
  }
  const pts = [];
  for (let k = 0; k <= 160; k++) { const x = c.x1 + (c.x2 - c.x1) * k / 160; pts.push(`${n1(X(x))},${n1(Y(yArc(x)))}`); }
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${ARCO}" stroke-width="2.6"/>`;
  const exigido = R.EX && R.EX.glo;
  s += texto(W - 24, 34, `Bishop · ${textoFS(c)}` + (exigido ? ` (exigido ${f2(exigido)})` : ''),
             { tam: 12, peso: 700, color: !exigido || c.FS >= exigido ? '#1f6f4a' : '#b0362b', anc: 'end' });
  s += '</svg>';
  return s;
}
