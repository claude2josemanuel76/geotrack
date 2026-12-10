/* ============================================================
   HINCA Suite · Muros de hormigón · Dibujos
   ------------------------------------------------------------
   Sección, plano de armado y esfuerzos, como cadenas SVG (para
   el lienzo y para la nota de cálculo). Como en la hinca, el
   terreno retenido va a la izquierda y el lado visto a la derecha.
   ============================================================ */
import { alturaTerreno } from '../../core/calculo.js';
import { COLOR_GRAN, COLOR_COH } from '../dibujo.js';
import { xIntrados, espesorAlzado } from '../../core/muro/modelo.js';
import { textoBarras, momentoUltimo } from '../../core/muro/seccion.js';
import { areaPorMetro } from '../../core/muro/materiales.js';
import { empujePlano } from '../../core/muro/empujes.js';
import { abajo, textoFS } from '../../core/formato.js';
import { nfDe } from '../../core/agua.js';

const f1 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(1).replace('.', ','));
const f2 = x => (x === null || x === undefined || !isFinite(x) ? '—' : x.toFixed(2).replace('.', ','));
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n1 = v => v.toFixed(1);

const HORMIGON = '#c9d1d9', ARISTA = '#4a5a6a', TIERRA = '#6b5f49', AGUA = '#2a7fb8';
const ACERO = '#b0362b';

/* color de cada estrato, como en la sección de la hinca */
function colores(estratos) {
  let iG = 0, iC = 0;
  return estratos.map(s => s.color || (s.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length] : COLOR_GRAN[iG++ % COLOR_GRAN.length]));
}

/* Transformación del mundo (x desde la punta hacia el trasdós, y hacia arriba)
   al lienzo, con el trasdós a la izquierda. */
function marco(x0, x1, y0, y1, W, A, m) {
  const esc = Math.min((W - m.izq - m.der) / (x1 - x0), (A - m.arr - m.aba) / (y1 - y0));
  const ancho = (x1 - x0) * esc, alto = (y1 - y0) * esc;
  const ox = m.izq + (W - m.izq - m.der - ancho) / 2, oy = m.arr + (A - m.arr - m.aba - alto) / 2;
  return { esc, X: x => ox + (x1 - x) * esc, Y: y => oy + (y1 - y) * esc };
}

const linea = (a, b, c, d, color, w = 1, extra = '') =>
  `<line x1="${n1(a)}" y1="${n1(b)}" x2="${n1(c)}" y2="${n1(d)}" stroke="${color}" stroke-width="${w}" ${extra}/>`;
const texto = (x, y, t, o = {}) =>
  `<text x="${n1(x)}" y="${n1(y)}" font-size="${o.tam || 11}" fill="${o.color || '#33404f'}"`
  + ` text-anchor="${o.anc || 'start'}" font-weight="${o.peso || 400}"${o.rot ? ` transform="rotate(${o.rot} ${n1(x)} ${n1(y)})"` : ''}>${esc(t)}</text>`;
const poli = (pts, fill, stroke = 'none', w = 1, extra = '') =>
  `<polygon points="${pts.map(p => n1(p[0]) + ',' + n1(p[1])).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;

/* cota vertical u horizontal con su texto */
function cota(x1, y1, x2, y2, t, color = '#2f5f96', lado = 1) {
  let s = linea(x1, y1, x2, y2, color, 1);
  const vert = Math.abs(x1 - x2) < 0.5;
  if (vert) {
    s += linea(x1 - 4, y1, x1 + 4, y1, color) + linea(x2 - 4, y2, x2 + 4, y2, color);
    s += texto(x1 + 6 * lado, (y1 + y2) / 2 + 4, t, { tam: 10.5, peso: 600, color, anc: lado > 0 ? 'start' : 'end' });
  } else {
    s += linea(x1, y1 - 4, x1, y1 + 4, color) + linea(x2, y2 - 4, x2, y2 + 4, color);
    s += texto((x1 + x2) / 2, y1 + 13 * lado, t, { tam: 10.5, peso: 600, color, anc: 'middle' });
  }
  return s;
}

/* contorno del muro (alzado + zapata + diente) en el lienzo */
function contorno(G, T) {
  const p = [[0, 0]];
  if (G.diente) p.push([G.diente.x0, 0], [G.diente.x0, -G.diente.h], [G.diente.x1, -G.diente.h], [G.diente.x1, 0]);
  p.push([G.B, 0], [G.B, G.hz], [G.xB0, G.hz], [G.xB1, G.Htot], [G.xF1, G.Htot], [G.xF0, G.hz], [0, G.hz]);
  return p.map(([x, y]) => [T.X(x), T.Y(y)]);
}

/* Estratos con su rótulo, el terreno que asoma sobre la coronación, el aire de
   delante y los niveles de agua: el fondo de todas las láminas del muro. */
function terreno(m, G, T, x0, x1, yMinT, y1, col) {
  let s = '';
  /* estratos, de la coronación hacia abajo */
  let z = 0;
  const XL = T.X(x1), XR = T.X(x0);
  const estr = m.estratos || [];
  estr.forEach((L, i) => {
    const ya = G.Htot - z, yb = i === estr.length - 1 ? yMinT : Math.max(G.Htot - z - L.e, yMinT);
    z += +L.e || 0;
    if (ya <= yMinT) return;
    s += `<rect x="${n1(XL)}" y="${n1(T.Y(ya))}" width="${n1(XR - XL)}" height="${n1(T.Y(yb) - T.Y(ya))}" fill="${col[i]}" stroke="#9c8f76" stroke-width=".5"/>`;
    const yt = (T.Y(ya) + T.Y(Math.max(yb, yMinT))) / 2 + 4;
    s += texto(XL - 8, yt, L.n || 'Estrato ' + (i + 1), { tam: 10, anc: 'end', color: '#5b5141' });
    s += texto(XL - 8, yt + 12, `φ′ ${f1(L.phi)}° · γ ${f1(L.g)}` + (L.dr === 'coh' ? ` · cu ${f1(L.cu)}` : ''), { tam: 8.5, anc: 'end', color: '#7b7462' });
  });
  /* el terreno que asoma sobre la coronación, detrás */
  if (alturaTerreno(G.terreno, x1 - G.xB1) > 0) {
    const pts = [[T.X(G.xB1), T.Y(G.Htot)]];
    for (let x = G.xB1; x <= x1 + 1e-9; x += (x1 - G.xB1) / 60) pts.push([T.X(x), T.Y(G.Htot + alturaTerreno(G.terreno, x - G.xB1))]);
    pts.push([T.X(x1), T.Y(G.Htot)]);
    s += poli(pts, col[0] || '#efe0b4', '#9c8f76', 0.5);
  }
  /* delante: el terreno llega a yF; por encima, aire */
  const xc = xIntrados(G, G.yF);
  s += poli([[T.X(x0), T.Y(G.yF)], [T.X(xc), T.Y(G.yF)], [T.X(G.xF1), T.Y(G.Htot)], [T.X(x0), T.Y(G.Htot)], [T.X(x0), T.Y(G.yF)]], '#ffffff');
  /* agua */
  const ywT = G.Htot - nfDe(m, 'nfT'), ywF = G.yF - nfDe(m, 'nfI');
  const marcaAgua = (xa, xb, y) => {
    if (!(y > yMinT && y < y1)) return '';
    const yy = T.Y(y);
    return linea(T.X(xa), yy, T.X(xb), yy, AGUA, 1.3, 'stroke-dasharray="7 4"')
      + `<path d="M${n1(T.X(xa) + 16)} ${n1(yy - 8)} l10 0 l-5 8 z" fill="${AGUA}"/>`;
  };
  if (ywT < G.Htot + alturaTerreno(G.terreno, x1 - G.xB1)) s += marcaAgua(x1, G.B, Math.min(ywT, G.Htot));
  if (ywF <= G.yF) s += marcaAgua(0, x0, ywF);
  return s;
}

/* el muro encima del terreno y las líneas de la superficie a los dos lados */
function muroYTerreno(G, T, x0, x1) {
  let s = poli(contorno(G, T), HORMIGON, ARISTA, 1.3);
  const pts = [];
  for (let x = G.xB1; x <= x1 + 1e-9; x += (x1 - G.xB1) / 60) pts.push(`${n1(T.X(x))},${n1(T.Y(G.Htot + alturaTerreno(G.terreno, x - G.xB1)))}`);
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${TIERRA}" stroke-width="1.6"/>`;
  s += linea(T.X(x0), T.Y(G.yF), T.X(xIntrados(G, G.yF)), T.Y(G.yF), TIERRA, 1.6);
  return s;
}

/**
 * Sección del muro con el terreno, el agua, las cargas y las cotas; con un
 * resultado, también los empujes sobre el trasdós virtual y las tensiones bajo la zapata.
 */
export function seccionMuro(m, G, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560;
  const estr = m.estratos || [];
  const col = colores(estr);
  const a = Math.max(1.2, 0.45 * G.Htot), b = Math.max(1.8, 0.8 * G.Htot);
  const x0 = -a, x1 = G.B + b;
  /* el terreno baja hasta dejar sitio al diagrama de tensiones bajo la zapata */
  const yb0 = G.diente ? -G.diente.h : 0;
  const yMinT = -Math.max(0.9, -yb0 + 0.5, 0.25 * G.Htot, R ? -yb0 + 0.18 * G.Htot + 0.15 : 0);
  const asoma = alturaTerreno(G.terreno, x1 - G.xB1);
  const q = +m.cargas.q || 0, F = m.cargas.franja || {};
  const y1 = G.Htot + asoma + ((q > 0 || +F.q > 0) ? 0.18 * G.Htot + 0.3 : 0.25);
  const T = marco(x0, x1, yMinT, y1, W, A, { izq: 150, der: 120, arr: 24, aba: 34 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  s += terreno(m, G, T, x0, x1, yMinT, y1, col);

  /* empujes sobre el trasdós virtual y tensiones bajo la zapata */
  if (R && R.V && o.empujes !== false) {
    const pf = R.V.porFase.find(f => f.fase === R.V.vuelco.fase) || R.V.porFase[0];
    const nod = pf.E.nodos;
    const pmax = Math.max(...nod.map(n => n.ehG + n.ehQ), 1);
    const k = Math.min(0.9 * b, 0.35 * G.Htot) * T.esc / pmax;
    const XB = T.X(G.B);
    const ptsG = [[XB, T.Y(nod[0].y)], ...nod.map(n => [XB - n.ehG * k, T.Y(n.y)]), [XB, T.Y(nod[nod.length - 1].y)]];
    const ptsT = [[XB, T.Y(nod[0].y)], ...nod.map(n => [XB - (n.ehG + n.ehQ) * k, T.Y(n.y)]), [XB, T.Y(nod[nod.length - 1].y)]];
    s += linea(XB, T.Y(pf.E.yTop), XB, T.Y(0), '#7b8694', 1, 'stroke-dasharray="6 3"');
    s += poli(ptsT, 'rgba(240,160,42,.30)', '#c97f12', 0.8);
    s += poli(ptsG, 'rgba(178,58,30,.28)', '#9c3d2e', 0.8);
    const Et = pf.E.EhG + pf.E.EhQ;
    const yE = Et > 0 ? (pf.E.MyG + pf.E.MyQ) / Et : 0;
    s += linea(XB - 46, T.Y(yE), XB - 4, T.Y(yE), '#9c3d2e', 2) + `<path d="M${n1(XB - 4)} ${n1(T.Y(yE))} l-8 -4 l0 8 z" fill="#9c3d2e"/>`;
    s += texto(XB - 50, T.Y(yE) - 5, `${m.hip && m.hip.empuje === 'reposo' ? 'E0' : 'Ea'} = ${f1(Et)} kN/m`, { tam: 10, anc: 'end', color: '#9c3d2e', peso: 600 });
    /* sin talón, el plano es el propio trasdós del alzado */
    if (G.Lt > 0.01) s += texto(XB + 11, T.Y(pf.E.yTop) + 6, 'trasdós virtual', { tam: 9, color: '#7b8694', rot: 90 });
    /* tensiones en la base */
    const B0 = R.V.base;
    const sm = Math.max(B0.smax, 1);
    const kb = 0.18 * G.Htot * T.esc / sm;
    const sig = x => {
      if (Math.abs(B0.e) <= G.B / 6) return B0.smax + (B0.smin - B0.smax) * (B0.e >= 0 ? x / G.B : (G.B - x) / G.B);
      const c = B0.contacto, d = B0.e >= 0 ? x : G.B - x;
      return d >= c ? 0 : B0.smax * (1 - d / c);
    };
    const pts = [[T.X(0), T.Y(yb0)]];
    for (let i = 0; i <= 40; i++) { const x = G.B * i / 40; pts.push([T.X(x), T.Y(yb0) + sig(x) * kb]); }
    pts.push([T.X(G.B), T.Y(yb0)]);
    s += poli(pts, 'rgba(47,95,150,.22)', '#2f5f96', 0.8);
    s += texto(T.X(0) - 4, T.Y(yb0) + sig(0) * kb + 12, `${f1(sig(0))} kPa`, { tam: 9.5, anc: 'end', color: '#2f5f96' });
    s += texto(T.X(G.B) + 4, T.Y(yb0) + sig(G.B) * kb + 12, `${f1(sig(G.B))} kPa`, { tam: 9.5, color: '#2f5f96' });
  }

  s += muroYTerreno(G, T, x0, x1);
  /* sobrecargas */
  if (q > 0) {
    const tope = [];
    for (let i = 0; i <= 10; i++) {
      const x = G.xB1 + 0.12 + (x1 - G.xB1 - 0.24) * i / 10;
      const ys = T.Y(G.Htot + alturaTerreno(G.terreno, x - G.xB1));
      s += linea(T.X(x), ys - 18, T.X(x), ys - 3, '#4a5c70', 1.1) + `<path d="M${n1(T.X(x) - 3)} ${n1(ys - 8)} L${n1(T.X(x))} ${n1(ys - 2)} L${n1(T.X(x) + 3)} ${n1(ys - 8)} z" fill="#4a5c70"/>`;
      tope.push(`${n1(T.X(x))},${n1(ys - 18)}`);
    }
    s += `<polyline points="${tope.join(' ')}" fill="none" stroke="#4a5c70" stroke-width="1.1"/>`;
    s += texto(T.X(x1) + 2, T.Y(G.Htot + asoma) - 24, `q = ${f1(q)} kPa`, { tam: 10.5, peso: 600, color: '#3b4a5c' });
  }
  if (+F.q > 0) {
    const xa = G.xB1 + (+F.a || 0), xb = xa + (+F.b || 0);
    const ya = T.Y(G.Htot + alturaTerreno(G.terreno, (xa + xb) / 2 - G.xB1)) - 30;
    s += `<rect x="${n1(T.X(xb))}" y="${n1(ya)}" width="${n1(T.X(xa) - T.X(xb))}" height="8" fill="rgba(74,92,112,.35)" stroke="#4a5c70"/>`;
    s += texto((T.X(xa) + T.X(xb)) / 2, ya - 4, `franja ${f1(+F.q)} kPa`, { tam: 9.5, anc: 'middle', color: '#3b4a5c' });
  }
  /* cargas en coronación: N hacia abajo sobre el eje del alzado, H hacia el lado visto */
  const xcr = T.X((G.xF1 + G.xB1) / 2), ycr = T.Y(G.Htot);
  if (+m.cargas.N) s += linea(xcr, ycr - 34, xcr, ycr - 9, '#9c3d2e', 2)
    + `<path d="M${n1(xcr - 4)} ${n1(ycr - 10)} L${n1(xcr)} ${n1(ycr - 2)} L${n1(xcr + 4)} ${n1(ycr - 10)} z" fill="#9c3d2e"/>`
    + texto(xcr + 6, ycr - 26, `N ${f1(+m.cargas.N)} kN/m`, { tam: 9.5, color: '#9c3d2e' });
  if (+m.cargas.Hc) {
    const xh = T.X(G.xF1);
    s += linea(xh + 4, ycr - 5, xh + 30, ycr - 5, '#9c3d2e', 2)
      + `<path d="M${n1(xh + 38)} ${n1(ycr - 5)} L${n1(xh + 29)} ${n1(ycr - 9)} L${n1(xh + 29)} ${n1(ycr - 1)} z" fill="#9c3d2e"/>`
      + texto(xh + 42, ycr - 1, `H ${f1(+m.cargas.Hc)} kN/m`, { tam: 9.5, color: '#9c3d2e' });
  }

  /* cotas */
  const XD = T.X(x0) + 26;
  s += cota(XD, T.Y(G.Htot), XD, T.Y(G.hz), `H = ${f2(G.H)} m`);
  s += cota(XD, T.Y(G.hz), XD, T.Y(0), `${f2(G.hz)}`);
  if (G.hf > 0) s += cota(XD + 52, T.Y(G.yF), XD + 52, T.Y(G.hz), `${f2(G.hf)}`, '#7b8694');
  const YB = T.Y(yMinT) + 14;
  s += cota(T.X(G.B), YB, T.X(0), YB, `B = ${f2(G.B)} m`);
  /* puntera y talón dentro de la zapata; espesores en coronación y en la base */
  const yZ = T.Y(G.hz / 2) + 4;
  if (G.Lp > 0) s += texto((T.X(0) + T.X(G.Lp)) / 2, yZ, f2(G.Lp), { tam: 9.5, anc: 'middle', color: '#2f5f96' });
  if (G.Lt > 0.005) s += texto((T.X(G.xB0) + T.X(G.B)) / 2, yZ, f2(G.Lt), { tam: 9.5, anc: 'middle', color: '#2f5f96' });
  /* el espesor de coronación, junto a la cara vista para no pisar las cargas */
  s += texto(T.X(G.xF1) + 5, T.Y(G.Htot) + (+m.cargas.Hc ? 15 : 12), `tc ${f2(G.tc)}`, { tam: 9.5, color: '#2f5f96' });
  if (G.tb > G.tc + 1e-9) s += texto((T.X(G.xF0) + T.X(G.xB0)) / 2, yZ, f2(G.tb), { tam: 9.5, anc: 'middle', color: '#2f5f96' });
  s += '</svg>';
  return s;
}

/* punta de flecha en (x2, y2) para una flecha que viene de (x1, y1) */
function punta(x1, y1, x2, y2, color, t = 8) {
  const a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), s = Math.sin(a);
  const p = [[x2, y2], [x2 - t * c + t * 0.45 * s, y2 - t * s - t * 0.45 * c], [x2 - t * c - t * 0.45 * s, y2 - t * s + t * 0.45 * c]];
  return poli(p, color);
}
const flecha = (x1, y1, x2, y2, color, w = 2) => linea(x1, y1, x2, y2, color, w) + punta(x1, y1, x2, y2, color);

/* ======================= fuerzas sobre el muro ======================= */
/**
 * Las fuerzas de la estabilidad como vectores con su valor (kN/m), y la
 * resultante sobre la base con su excentricidad, al modo de la verificación de
 * equilibrio de GEO5. Con diente, también la superficie de deslizamiento de la
 * figura 6.15 del CTE. Es la fase que manda en el vuelco, la de la tabla.
 */
export function fuerzasMuroSVG(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 520;
  const G = R.G, V = R.V;
  const pf = V.porFase.find(f => f.fase === V.vuelco.fase) || V.porFase[0];
  const col = colores(m.estratos || []);
  const a = Math.max(1.4, 0.5 * G.Htot), b = Math.max(1.8, 0.7 * G.Htot);
  const x0 = -a, x1 = G.B + b;
  const yb0 = G.diente ? -G.diente.h : 0;
  const yMinT = -Math.max(0.7, -yb0 + 0.45, 0.16 * G.Htot);
  const asoma = alturaTerreno(G.terreno, x1 - G.xB1);
  const y1 = G.Htot + asoma + 0.2 * G.Htot + 0.2;
  const T = marco(x0, x1, yMinT, y1, W, A, { izq: 150, der: 40, arr: 18, aba: 18 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  s += terreno(m, G, T, x0, x1, yMinT, y1, col);
  /* un velo sobre el terreno para que se lean las flechas */
  s += `<rect width="${W}" height="${A}" fill="#ffffff" fill-opacity=".5"/>`;
  s += muroYTerreno(G, T, x0, x1);
  /* el trasdós virtual: lo que queda entre él y el alzado desliza con el muro */
  if (G.Lt > 0.01) {
    s += linea(T.X(G.B), T.Y(G.Htot + alturaTerreno(G.terreno, G.B - G.xB1)), T.X(G.B), T.Y(0), '#7b8694', 1, 'stroke-dasharray="6 3"');
  }

  const L = pf.fuerzas;
  const Fmax = Math.max(1, ...L.map(f => Math.abs(f.V || 0)), ...L.map(f => Math.abs(f.H || 0)));
  const Lmax = 0.3 * G.Htot * T.esc;
  const largo = F => Math.max(18, Math.abs(F) / Fmax * Lmax);
  const COLOR = { peso: '#33404f', tierras: '#5b5141', carga: '#9c3d2e', sobrecarga: '#4a5c70',
                  empuje: '#9c3d2e', agua: AGUA, frente: '#1f6f4a' };
  for (const f of L) {
    const c = COLOR[f.tipo] || '#33404f';
    if (f.V) {
      const X = T.X(f.x), Y = T.Y(f.yc !== undefined ? f.yc : G.hz / 2), l = largo(f.V);
      if (f.V > 0) {
        s += flecha(X, Y - l, X, Y, c, 2) + `<circle cx="${n1(X)}" cy="${n1(Y)}" r="2" fill="${c}"/>`;
        s += texto(X + 4, Y - l + 4, f1(f.V), { tam: 10, peso: 600, color: c });
      } else {
        /* la subpresión, desde abajo, sin pisar la cota de la excentricidad */
        const lw = Math.min(l, Math.max(T.Y(yMinT) - Y - 30, 14));
        s += flecha(X, Y + lw, X, Y, c, 2);
        s += texto(X - 5, Y + lw - 2, f1(-f.V), { tam: 10, peso: 600, color: c, anc: 'end' });
      }
    }
    if (f.H) {
      const Y = T.Y(f.y), l = largo(f.H);
      if (f.H > 0) {
        /* hacia el lado visto: en el trasdós virtual los empujes, en coronación las cargas */
        const Xp = f.tipo === 'empuje' ? T.X(G.B) : T.X(G.xB1);
        const Yp = f.tipo === 'empuje' ? Y : Y - 6;
        s += flecha(Xp - l, Yp, Xp, Yp, c, 2);
        s += texto(Xp - l - 4, Yp + 4, f1(f.H), { tam: 10, peso: 600, color: c, anc: 'end' });
      } else {
        const Xp = T.X(0);
        s += flecha(Xp + l, Y, Xp, Y, c, 2);
        s += texto(Xp + l + 4, Y + 4, f1(-f.H), { tam: 10, peso: 600, color: c });
      }
    }
    if (f.M) {
      const cx = T.X((G.xF1 + G.xB1) / 2), cy = T.Y(G.Htot) - 22, r = 11;
      s += `<path d="M${n1(cx - r)} ${n1(cy)} A${r} ${r} 0 1 1 ${n1(cx)} ${n1(cy + r)}" fill="none" stroke="${c}" stroke-width="1.6"/>`;
      s += punta(cx + 6, cy + r, cx, cy + r, c, 7);
      s += texto(cx + r + 5, cy - 4, `M ${f1(f.M)}`, { tam: 10, peso: 600, color: c });
    }
  }

  /* la resultante sobre la base, que pasa a la distancia xR de la punta */
  const B0 = V.base, Hr = pf.Hb || 0, Vr = B0.V;
  if (Vr > 0) {
    const Rr = Math.hypot(Hr, Vr), kR = 0.32 * G.Htot * T.esc / Rr;
    const Xt = T.X(B0.xR), Yt = T.Y(0);
    const Xc = Xt - Hr * kR, Yc = Yt - Vr * kR;
    s += flecha(Xc, Yc, Xt, Yt, '#1d2733', 3);
    s += texto(Xc - 6, Yc - 6, `R = ${f1(Rr)}`, { tam: 10.5, peso: 700, color: '#1d2733', anc: 'end' });
    /* la excentricidad, acotada al pie de la lámina */
    const yc = T.Y(yMinT) - 12, Xm = T.X(G.B / 2);
    s += linea(Xm, T.Y(0) - 4, Xm, yc + 4, '#1d2733', 1, 'stroke-dasharray="3 2"');
    if (Math.abs(B0.e) > 0.005) s += cota(Math.min(Xm, Xt), yc, Math.max(Xm, Xt), yc, `e = ${f2(Math.abs(B0.e))} m`, '#1d2733');
  }

  /* con diente, la superficie de deslizamiento del CTE */
  const Dd = V.desliz && V.desliz.diente;
  if (Dd) {
    const pts = Dd.S.map(([x, y]) => `${n1(T.X(x))},${n1(T.Y(y))}`).join(' ');
    s += `<polyline points="${pts}" fill="none" stroke="#b0362b" stroke-width="1.6" stroke-dasharray="7 4"/>`;
    if (!Dd.enPunta) {
      const [xa, ya] = Dd.S[0], [xb, yb] = Dd.S[1];
      s += texto(T.X(xa + 0.3 * (xb - xa)), T.Y(ya + 0.3 * (yb - ya)) + 13, `α = ${f1(Dd.alfa)}°`, { tam: 10, peso: 600, color: '#b0362b', anc: 'middle' });
    }
  }
  s += '</svg>';
  return s;
}

/* ======================= estabilidad global ======================= */
/** El círculo pésimo de Bishop sobre la sección, con su centro y su coeficiente. */
export function circuloMuroSVG(m, R, o = {}) {
  const c = R.glob;
  if (!c) return '';
  const W = o.ancho || 900, A = o.alto || 520;
  const G = R.G;
  const col = colores(m.estratos || []);
  const yArc = x => c.yc - Math.sqrt(Math.max(c.R * c.R - (x - c.xc) ** 2, 0));
  const x0 = Math.min(-Math.max(1.2, 0.3 * G.Htot), c.x1 - 0.5);
  const x1 = Math.max(G.B + Math.max(1.8, 0.5 * G.Htot), c.x2 + 0.5);
  const yMinT = Math.min(c.yc - c.R - 0.4, (G.diente ? -G.diente.h : 0) - 0.6);
  let y1 = G.Htot + alturaTerreno(G.terreno, x1 - G.xB1) + 0.3;
  /* el centro se dibuja si no obliga a encoger demasiado la sección */
  const conCentro = c.yc + 0.4 <= y1 + 0.8 * G.Htot;
  if (conCentro) y1 = Math.max(y1, c.yc + 0.4);
  const T = marco(x0, x1, yMinT, y1, W, A, { izq: 150, der: 30, arr: 18, aba: 18 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  s += terreno(m, G, T, x0, x1, yMinT, y1, col);
  s += muroYTerreno(G, T, x0, x1);
  const pts = [];
  for (let k = 0; k <= 160; k++) {
    const x = c.x1 + (c.x2 - c.x1) * k / 160;
    pts.push(`${n1(T.X(x))},${n1(T.Y(yArc(x)))}`);
  }
  if (conCentro) {
    const Xc = T.X(c.xc), Yc = T.Y(c.yc);
    s += linea(Xc, Yc, T.X(c.x1), T.Y(yArc(c.x1)), '#e0662a', 0.9, 'stroke-dasharray="5 4"');
    s += linea(Xc, Yc, T.X(c.x2), T.Y(yArc(c.x2)), '#e0662a', 0.9, 'stroke-dasharray="5 4"');
    s += linea(Xc - 6, Yc, Xc + 6, Yc, '#e0662a', 1.6) + linea(Xc, Yc - 6, Xc, Yc + 6, '#e0662a', 1.6);
    s += texto(Xc + 9, Yc - 6, `R = ${f2(c.R)} m`, { tam: 10, color: '#a5481c' });
  }
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#e0662a" stroke-width="2.6"/>`;
  const exigido = R.EX && R.EX.glo;
  s += texto(T.X(x0) - 10, 34, `Bishop · ${textoFS(c)}` + (exigido ? ` (exigido ${f2(exigido)})` : ''),
             { tam: 12, peso: 700, color: c.FS >= (exigido || 0) ? '#1f6f4a' : '#b0362b', anc: 'end' });
  s += '</svg>';
  return s;
}

/* ======================= plano de armado ======================= */
export function planoArmado(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560;
  const G = R.G, arm = R.arm;
  if (!arm || !arm.alzado || !arm.alzado.vertical || !arm.zapata || !arm.zapata.inferior) {
    return `<svg viewBox="0 0 ${W} ${A}"><text x="${W / 2}" y="${A / 2}" text-anchor="middle" fill="#5d6a7a">No hay armado que dibujar.</text></svg>`;
  }
  const Az = arm.alzado, Z = arm.zapata;
  const c = R.V.ctx.mat.rec / 1000, cz = R.V.ctx.mat.recZ / 1000;
  const yMin = G.diente ? -G.diente.h : 0;
  const T = marco(-0.35, G.B + 0.35, yMin - 0.35, G.Htot + 0.3, W - 300, A, { izq: 40, der: 30, arr: 20, aba: 40 });
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  s += poli(contorno(G, T), '#eef1f4', ARISTA, 1.3);
  const px = mm => Math.max(mm / 1000 * T.esc, 1.6);
  const barra = (pts, phi) => `<polyline points="${pts.map(([x, y]) => n1(T.X(x)) + ',' + n1(T.Y(y))).join(' ')}" fill="none" stroke="${ACERO}" stroke-width="${n1(px(phi))}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const punto = (x, y, phi) => `<circle cx="${n1(T.X(x))}" cy="${n1(T.Y(y))}" r="${n1(Math.max(px(phi) / 2 + 0.6, 2))}" fill="${ACERO}"/>`;
  const phiH = (Az.horiz || { phi: 10 }).phi / 1000, phiV = Az.vertical.phi / 1000, phiF = Az.frente.phi / 1000;
  const phiI = Z.inferior.phi / 1000, phiS = Z.superior.phi / 1000;
  const yIn = cz + phiI / 2, ySu = G.hz - cz - phiS / 2;
  const xBack = y => G.xB0 + (G.xB1 - G.xB0) * Math.min(Math.max((y - G.hz) / G.H, 0), 1);
  const xFront = y => G.xF0 + (G.xF1 - G.xF0) * Math.min(Math.max((y - G.hz) / G.H, 0), 1);
  const oV = c + phiH + phiV / 2, oF = c + phiH + phiF / 2;
  const pataV = Math.max(15 * phiV, 0.25), pataF = Math.max(15 * phiF, 0.20);
  const yPata = cz + phiI + phiV / 2;
  /* Las patillas, hacia fuera del alzado: la unión del trasdós con el talón
     es un nudo que se abre, y la barra traccionada ha de anclarse en la zona
     comprimida de la zapata; sin talón, hacia la puntera. */
  const sT = G.Lt > 0 ? 1 : -1, sF = G.Lp > 0 ? -1 : 1;
  /* ① vertical del trasdós, con patilla hacia la cara vista en la coronación */
  const top = G.Htot - c;
  const Co = Az.coronacion, pc = Co ? Co.patilla / 1000 : 0;
  const yTv = top - phiH - phiV / 2, yTf = yTv - Math.max(phiV, phiF);
  const xTv = xBack(top) - oV, xTf = xFront(top) + oF;
  s += barra([...(Co ? [[xTv - pc, yTv]] : []), [xTv, Co ? yTv : top], [xBack(G.hz) - oV, G.hz], [G.xB0 - oV, yPata], [G.xB0 - oV + sT * pataV, yPata]], Az.vertical.phi);
  /* ② refuerzo de arranque, junto a la anterior */
  if (Az.refuerzo) {
    const yr = G.hz + Az.refuerzo.h, d = 3 / T.esc;
    s += barra([[xBack(yr) - oV - d, yr], [G.xB0 - oV - d, G.hz], [G.xB0 - oV - d, yPata + d], [G.xB0 - oV + sT * pataV - d, yPata + d]], Az.refuerzo.phi);
  }
  /* ③ vertical de la cara vista */
  s += barra([...(Co ? [[xTf + pc, yTf]] : []), [xTf, Co ? yTf : top], [xFront(G.hz) + oF, G.hz], [G.xF0 + oF, yPata], [G.xF0 + oF + sF * pataF, yPata]], Az.frente.phi);
  /* ⑧ los dos redondos de coronación, en las esquinas de las patillas */
  if (Co) {
    const r = Co.phi / 2000;
    s += punto(xTv - phiV / 2 - r, yTv - phiV / 2 - r, Co.phi);
    s += punto(xTf + phiF / 2 + r, yTf - phiF / 2 - r, Co.phi);
  }
  /* ④ horizontales: puntos en las dos caras */
  if (Az.horiz) {
    const sh = Az.horiz.s / 100;
    for (let y = G.hz + sh / 2; y < G.Htot - c; y += sh) {
      s += punto(xBack(y) - c - phiH / 2, y, Az.horiz.phi);
      s += punto(xFront(y) + c + phiH / 2, y, Az.horiz.phi);
    }
  }
  /* ⑤ inferior y ⑥ superior de la zapata, con patillas */
  const pataZ = Math.min(G.hz - 2 * cz, 0.30);
  s += barra([[cz, yIn + pataZ], [cz, yIn], [G.B - cz, yIn], [G.B - cz, yIn + pataZ]], Z.inferior.phi);
  s += barra([[cz, ySu - pataZ], [cz, ySu], [G.B - cz, ySu], [G.B - cz, ySu - pataZ]], Z.superior.phi);
  /* ⑦ reparto: puntos */
  const rep = (b, y) => { let t = ''; if (!b) return t; const sr = b.s / 100; for (let x = cz + 0.05; x < G.B - cz; x += sr) t += punto(x, y, b.phi); return t; };
  s += rep(Z.repartoInf, yIn + phiI / 2 + (Z.repartoInf ? Z.repartoInf.phi / 2000 : 0));
  s += rep(Z.repartoSup, ySu - phiS / 2 - (Z.repartoSup ? Z.repartoSup.phi / 2000 : 0));

  /* marcas */
  const marca = (n, x, y, xt, yt) => linea(T.X(x), T.Y(y), xt, yt, '#5d6a7a', 0.8)
    + `<circle cx="${n1(xt)}" cy="${n1(yt)}" r="9" fill="#fff" stroke="${ACERO}" stroke-width="1.2"/>`
    + texto(xt, yt + 3.8, String(n), { tam: 10, anc: 'middle', peso: 700, color: ACERO });
  const yMid = G.hz + G.H * 0.6;
  s += marca(1, xBack(yMid) - oV, yMid, T.X(xBack(yMid)) - 40, T.Y(yMid) - 10);
  if (Az.refuerzo) s += marca(2, xBack(G.hz + Az.refuerzo.h * 0.5) - oV, G.hz + Az.refuerzo.h * 0.5, T.X(xBack(G.hz)) - 40, T.Y(G.hz + Az.refuerzo.h * 0.5) + 6);
  s += marca(3, xFront(yMid) + oF, yMid, T.X(xFront(yMid)) + 36, T.Y(yMid));
  s += marca(4, xFront(G.hz + G.H * 0.3) + c, G.hz + G.H * 0.3, T.X(xFront(G.hz + G.H * 0.3)) + 36, T.Y(G.hz + G.H * 0.3));
  s += marca(5, G.B * 0.3, yIn, T.X(G.B * 0.3), T.Y(yMin) + 22);
  s += marca(6, G.B * 0.8, ySu, T.X(G.B * 0.8), T.Y(G.Htot * 0.15 + G.hz) - 4);
  if (Z.repartoInf) s += marca(7, G.B * 0.55, yIn + phiI, T.X(G.B * 0.55), T.Y(yMin) + 22);
  if (Co) s += marca(8, xTv - phiV / 2 - Co.phi / 2000, yTv, T.X(xBack(G.Htot)) + 34, T.Y(G.Htot) - 4);

  /* leyenda */
  const filas = [
    [1, 'Vertical del trasdós', verticalCorrida(Az), Co ? 'patillas en la zapata y en coronación' : 'altura completa, patilla en la zapata'],
    ...(Az.refuerzo ? [[2, 'Refuerzo de arranque', Az.refuerzo, `hasta ${f2(Az.refuerzo.h)} m sobre la zapata`]] : []),
    [3, 'Vertical de la cara vista', Az.frente, Co ? 'patillas en la zapata y en coronación' : 'altura completa'],
    [4, 'Horizontal, cada cara', Az.horiz, 'a lo largo del muro'],
    [5, 'Zapata · inferior', Z.inferior, 'transversal, con patillas'],
    [6, 'Zapata · superior', Z.superior, 'transversal, con patillas'],
    [7, 'Zapata · reparto', Z.repartoInf, 'longitudinal, inferior y superior'],
    ...(Co ? [[8, 'Coronación', Co, `patillas de ${Math.round(Co.patilla)} mm`, `${Co.n} Ø${Co.phi} longitudinales`]] : []),
  ];
  let yl = 34;
  const xl = W - 290;
  s += texto(xl, yl, 'ARMADO', { tam: 12, peso: 700, color: '#1e3a32' });
  yl += 16;
  filas.forEach(([n, nom, b, nota, txt]) => {
    if (!b) return;
    s += `<circle cx="${xl + 9}" cy="${yl + 9}" r="9" fill="#fff" stroke="${ACERO}" stroke-width="1.2"/>`
      + texto(xl + 9, yl + 12.8, String(n), { tam: 10, anc: 'middle', peso: 700, color: ACERO });
    s += texto(xl + 26, yl + 9, nom, { tam: 10.5, peso: 600 });
    s += texto(xl + 26, yl + 22, (txt || textoBarras(b)) + ' · ' + nota, { tam: 9.5, color: '#5d6a7a' });
    yl += 34;
  });
  s += texto(xl, yl + 8, `Recubrimientos: alzado ${f1(c * 1000)} mm · zapata ${f1(cz * 1000)} mm`, { tam: 9.5, color: '#5d6a7a' });
  s += texto(xl, yl + 22, `Solape de las esperas: ${f1(Az.solape)} mm · anclaje ${f1(Az.anclaje.necesario)} mm`, { tam: 9.5, color: '#5d6a7a' });
  s += texto(xl, yl + 36, `${R.V.ctx.mat.H.nom} · ${R.V.ctx.mat.A.id} · recubrimiento ${R.V.ctx.mat.rec} mm`, { tam: 9.5, color: '#5d6a7a' });
  s += '</svg>';
  return s;
}

/* ======================= esfuerzos ======================= */
/** Barras verticales del trasdós que llegan a la coronación (sin el refuerzo). */
export const verticalCorrida = Az => (Az.refuerzo ? { phi: Az.vertical.phi, s: Az.refuerzo.s } : (Az.verticalCompleta || Az.vertical));

/* Momento que resiste la armadura vertical dispuesta en cada sección del
   alzado: la corrida en toda la altura y el refuerzo por debajo de su corte. */
export function momentoResistente(R) {
  const Az = R.arm && R.arm.alzado;
  if (!Az || !Az.vertical) return null;
  const { G } = R, mat = R.V.ctx.mat;
  const phiH = Az.horiz ? Az.horiz.phi : 12, phiV = Az.vertical.phi;
  const v = verticalCorrida(Az);
  const As0 = areaPorMetro(v.phi, v.s);
  const AsR = Az.refuerzo ? areaPorMetro(Az.refuerzo.phi, Az.refuerzo.s) : 0;
  return Az.s.map(s => {
    const d = espesorAlzado(G, s) * 1000 - mat.rec - phiH - phiV / 2;
    const As = As0 + (Az.refuerzo && s >= G.H - Az.refuerzo.h - 1e-9 ? AsR : 0);
    return momentoUltimo(As, d, mat.H, mat.A);
  });
}

export function esfuerzosMuro(m, R, o = {}) {
  const W = o.ancho || 900, A = o.alto || 560;
  const G = R.G, Az = R.arm && R.arm.alzado;
  if (!Az || !Az.s) return `<svg viewBox="0 0 ${W} ${A}"><text x="${W / 2}" y="${A / 2}" text-anchor="middle" fill="#5d6a7a">Sin esfuerzos que dibujar.</text></svg>`;
  let s = `<svg viewBox="0 0 ${W} ${A}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" font-family="Segoe UI, sans-serif">`;
  s += `<rect width="${W}" height="${A}" fill="#ffffff"/>`;
  const top = 46, alto = A - top - 150;
  const Ys = sv => top + sv / G.H * alto;
  const panel = (x, w, titulo, valores, maximo, color, extra) => {
    let t = texto(x + w / 2, top - 18, titulo, { tam: 11, peso: 700, anc: 'middle', color: '#1e3a32' });
    t += linea(x, top, x, top + alto, '#8a94a3', 1);
    const k = (w - 20) / Math.max(maximo, 1e-6);
    const pts = [[x, top], ...Az.s.map((sv, i) => [x + valores[i] * k, Ys(sv)]), [x, top + alto]];
    t += poli(pts, color.fill, color.linea, 1);
    const iB = Az.s.length - 1;
    t += texto(x + valores[iB] * k + 4, top + alto - 4, f1(valores[iB]), { tam: 10, peso: 600, color: color.linea });
    if (extra) t += extra(k);
    return t;
  };
  /* empuje de cálculo sobre el alzado: la envolvente de las situaciones, en la
     misma malla que los esfuerzos */
  const nodos = R.V.porFase.map(f => empujePlano(R.V.ctx, 0, G.hz, f.fase, 0.02).nodos);   // el paso de esfuerzosAlzado
  const p = Az.s.map((_, i) => Math.max(...nodos.map(n => (n[i] ? R.EX.gG * n[i].ehG + R.EX.gQ * n[i].ehQ : 0))));
  const pmax = Math.max(...p, 1);
  s += panel(40, 200, 'Empuje de cálculo (kPa)', p, pmax, { fill: 'rgba(178,58,30,.25)', linea: '#9c3d2e' });
  /* momento con el resistente de la armadura dispuesta */
  const Md = Az.Md;
  const Mu = momentoResistente(R);
  const Mmax = Math.max(...Md, ...(Mu || []), 1);
  s += panel(300, 260, 'Momento de cálculo (kN·m/m)', Md, Mmax * 1.05, { fill: 'rgba(47,95,150,.22)', linea: '#2f5f96' },
    k => (Mu ? `<polyline points="${Az.s.map((sv, i) => n1(300 + Mu[i] * k) + ',' + n1(Ys(sv))).join(' ')}" fill="none" stroke="#2e7d44" stroke-width="1.4" stroke-dasharray="6 3"/>`
      + texto(300 + Mu[Mu.length - 1] * k - 4, top + alto + 14, `resistente ${f1(Mu[Mu.length - 1])}`, { tam: 9.5, anc: 'end', color: '#2e7d44' }) : ''));
  /* cortante con VRd,c */
  const Vd = Az.Vd, Vmax = Math.max(...Vd, Az.VRd || 0, 1);
  s += panel(620, 240, 'Cortante de cálculo (kN/m)', Vd, Vmax * 1.05, { fill: 'rgba(240,160,42,.28)', linea: '#c97f12' },
    k => linea(620 + Az.VRd * k, top, 620 + Az.VRd * k, top + alto, '#2e7d44', 1.2, 'stroke-dasharray="6 3"')
      + texto(620 + Az.VRd * k - 4, top + 12, `VRd,c ${f1(Az.VRd)}`, { tam: 9.5, anc: 'end', color: '#2e7d44' }));
  /* reparto bajo la zapata (estado límite último) */
  const Z = R.arm.zapata;
  if (Z && Z.reparto) {
    const y0 = A - 90, x0 = 120, w = W - 240;
    const sig = Z.reparto.sigma;
    const smax = Math.max(...Array.from({ length: 41 }, (_, i) => sig(G.B * i / 40)), 1);
    const k = 60 / smax;
    const X = x => x0 + (G.B - x) / G.B * w;                         // trasdós a la izquierda
    const pts = [[X(0), y0], ...Array.from({ length: 41 }, (_, i) => { const x = G.B * i / 40; return [X(x), y0 + sig(x) * k]; }), [X(G.B), y0]];
    s += texto(x0, y0 - 26, 'Tensiones bajo la zapata en estado límite último (kPa) y secciones de cálculo', { tam: 11, peso: 700, color: '#1e3a32' });
    s += `<rect x="${n1(X(G.B))}" y="${n1(y0 - 12)}" width="${n1(w)}" height="12" fill="${HORMIGON}" stroke="${ARISTA}"/>`;
    s += poli(pts, 'rgba(47,95,150,.22)', '#2f5f96', 1);
    s += linea(X(G.xF0), y0 - 18, X(G.xF0), y0 + 66, '#9c3d2e', 1, 'stroke-dasharray="4 3"');
    s += linea(X(G.xB0), y0 - 18, X(G.xB0), y0 + 66, '#9c3d2e', 1, 'stroke-dasharray="4 3"');
    if (G.Lp > 0) s += texto((X(0) + X(G.xF0)) / 2, y0 - 16, `puntera Md ${f1(Z.puntera.Md)}`, { tam: 9.5, anc: 'middle', color: '#9c3d2e' });
    if (G.Lt > 0) s += texto((X(G.xB0) + X(G.B)) / 2, y0 - 16, `talón Md ${f1(Z.talon.Md)}`, { tam: 9.5, anc: 'middle', color: '#9c3d2e' });
    s += texto(X(0) + 4, y0 + sig(0) * k + 4, f1(sig(0)), { tam: 9.5, color: '#2f5f96' });
    s += texto(X(G.B) - 4, y0 + sig(G.B) * k + 4, f1(sig(G.B)), { tam: 9.5, anc: 'end', color: '#2f5f96' });
  }
  s += '</svg>';
  return s;
}
