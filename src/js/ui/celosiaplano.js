/* ============================================================
   HINCA Suite · Planos de taller de las celosías
   ------------------------------------------------------------
   Para cada codal de celosía del foso, una hoja con lo que el
   taller necesita para fabricarlo: la vista general con los
   nudos acotados, la sección, el detalle de un nudo con su
   cartela y sus soldaduras, la placa de testa y el despiece
   con longitudes de corte y pesos.

   Lo que se calcula y lo que no:
   - Las soldaduras de las diagonales a las cartelas se
     dimensionan para la resistencia a pandeo de la diagonal
     (NbD), no para el axil del proyecto: así la unión nunca es
     más débil que la barra. Cordón en ángulo de EN 1993-1-8,
     4.5.3.3, con fvw = fu/(√3·βw) y el γM del proyecto.
   - Los nudos se reparten por igual en la longitud del cordón,
     con un paso que nunca pasa del de catálogo: recuadros más
     cortos y diagonales más cortas que las calculadas, del lado
     seguro.
   - Cartelas y placas de testa son de dimensionado constructivo,
     y así se dice en la hoja.
   ============================================================ */
import { hincadoPorNombre } from '../core/catalogos.js';
import { seccionDobleTe } from './formas.js';

const esc = s => String(s === null || s === undefined ? '' : s)
  .replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const n0 = x => Math.round(x).toLocaleString('es-ES');
const n1 = x => x.toFixed(1).replace('.', ',');
const arriba = (x, p) => Math.ceil(x / p - 1e-9) * p;
const g2 = x => arriba(x, 5);

const ACERO = '#53687A', CARTELA = '#b5702a', DIAG = '#1f6f4a', COTA = '#2f5f96', EJE = '#8c98a6';
const DENSIDAD = 7.85e-6;          // kg/mm³
const HOLGURA = 10;                // mm a cada lado entre la placa de testa y la viga, para calzos
const HUECO = 20;                  // mm libres entre las dos diagonales que llegan a un nudo
const CHAPAS = [8, 10, 12, 15, 20, 25, 30];

/* fu, βw y designación del acero según su límite elástico (EN 1993-1-8, tabla 4.1). */
function aceroDe(fy) {
  if (fy >= 355) return { fu: 490, bw: 0.90, nom: 'S355J2' };
  if (fy >= 275) return { fu: 430, bw: 0.85, nom: 'S275JR' };
  return { fu: 360, bw: 0.80, nom: 'S235JR' };
}

/** Los codales de celosía del foso, uno por nivel y dirección, con su marca. */
export function piezasCelosia(F) {
  if (!F || !F.ok) return [];
  const niveles = Array.isArray(F.niveles) && F.niveles.length ? F.niveles
    : [{ nombre: '', codales: F.codales || [], vigaElegida: F.vigaElegida }];
  const out = [];
  niveles.forEach(x => (x.codales || []).forEach(c => {
    if (c.perfil && c.pandeo && c.pandeo.celosia)
      out.push({ marca: 'CL-' + (out.length + 1), nivel: niveles.length > 1 ? x.nombre : '', x, c });
  }));
  return out;
}

/**
 * Geometría de taller de un codal de celosía: longitudes, nudos, cartelas,
 * soldaduras, placas y despiece. Todas las medidas en mm.
 */
export function despieceCelosia(c, x, m) {
  const k = c.perfil, p = c.pandeo, ch = k.cordon, dg = k.diagonal;
  const cuadrada = k.forma === 'cuadrada', pie = !cuadrada && !!p.dePie;
  const fy = +(m.foso && m.foso.fy) || 275, gM = +(m.acero && m.acero.gM) || 1.5;
  const acero = aceroDe(fy);

  /* el cordón: el IPE de tabla si está en el catálogo; si no, estimado */
  let tf, tw, chH = ch.h || ch.b, chB = ch.b;
  if (cuadrada) { tf = ch.t || ch.b / 10; tw = tf; }
  else {
    const t = hincadoPorNombre(ch.nom) || null;
    const est = seccionDobleTe({ h: ch.h, b: ch.b, A: ch.A });
    tf = t && t.tf ? t.tf : est.tf * 1000;
    tw = t && t.tw ? t.tw : est.tw * 1000;
  }

  /* longitudes: la luz menos las dos vigas de reparto y la holgura de calzos */
  const hViga = x && x.vigaElegida && x.vigaElegida.viga ? +x.vigaElegida.viga.h || 0 : 0;
  const Lfab = Math.floor((c.longitud * 1000 - 2 * hViga - 2 * HOLGURA) / 5) * 5;
  const dimTesta = cuadrada ? ch.b : ch.h;
  const tp = cuadrada ? (dimTesta <= 80 ? 15 : dimTesta <= 120 ? 20 : 25)
    : (dimTesta <= 270 ? 15 : dimTesta <= 400 ? 20 : dimTesta <= 500 ? 25 : 30);
  const Lc = Lfab - 2 * tp;                                  // corte del cordón

  /* nudos: medio recuadro igual en todo el cordón, nunca mayor que el de catálogo */
  const h0 = p.h0 * 1000;
  const mitades = Math.max(6, Math.ceil(Lc / (k.a / 2) - 1e-9));
  const medio = Lc / mitades;
  const th = Math.atan2(h0, medio);
  const dEje = Math.hypot(medio, h0);

  /* diagonal: corte recto a s del nudo para dejar HUECO con la otra */
  const bd = dg.b, td = dg.t, w = bd / 2;
  const s = arriba((HUECO / 2 + w * Math.sin(th)) / Math.cos(th), 5);
  const lc = Math.floor(dEje - 2 * s);

  /* cartela y soldadura de la diagonal (EN 1993-1-8, 4.5.3.3) */
  const tg = CHAPAS.find(t => t >= td + 2) || 30;
  const aw = Math.max(3, Math.floor(0.7 * Math.min(td, tg)));
  const fvw = acero.fu / (Math.sqrt(3) * acero.bw * gM);       // MPa, admisible como el resto
  const NdUnion = p.NbD;                                        // kN, la resistencia de la diagonal
  const Lw = NdUnion * 1000 / (fvw * aw);                       // mm de cordón en total
  const solape = Math.max(60, arriba(Lw / 2, 10));              // dos cordones laterales

  /* la cartela envuelve el solape de las dos diagonales, más 15 mm de borde */
  const u = [Math.cos(th), Math.sin(th)], nv = [-Math.sin(th), Math.cos(th)];
  let xMax = 0, yMax = 0;
  [s, s + solape].forEach(t => [-1, 1].forEach(sg => {
    const px = t * u[0] + sg * w * nv[0], py = t * u[1] + sg * w * nv[1];
    xMax = Math.max(xMax, Math.abs(px)); yMax = Math.max(yMax, py);
  }));
  const eCh = cuadrada ? ch.e * 10 : chB / 2;                  // del eje del cordón a su borde exterior
  const yBase = pie ? tw / 2 : -eCh + 10;                      // donde arranca la cartela
  const Lg = 2 * arriba(xMax + 15, 10);
  const yTop = arriba(yMax + 15, 10);
  const Hg = Math.round(yTop - yBase);
  const agCh = Math.max(3, Math.floor(0.7 * Math.min(tg, tf)));

  /* placa de testa: cubre la sección con 40 mm de vuelo */
  const anchoSec = k.h, altoSec = cuadrada ? k.h : chH;
  const [Wp, Hp] = cuadrada ? [k.h + 80, k.h + 80]
    : pie ? [chH + 80, k.h + 80] : [k.h + 80, chH + 80];
  const ap = Math.max(4, Math.min(Math.round(0.7 * tf), 12));

  /* despiece de una unidad */
  const planos = cuadrada ? 4 : (p.n || 1);
  const nCh = cuadrada ? 4 : 2;
  /* en los nudos de los extremos, media cartela contra la placa */
  const nDiag = planos * mitades, nCart = planos * (mitades - 1), nCartExt = planos * 2;
  const LgExt = g2(Lg / 2 + 10);
  const kgCh = nCh * Lc / 1000 * ch.kg;
  const kgDiag = nDiag * lc / 1000 * dg.kg;
  const kgCart = (nCart * Lg + nCartExt * LgExt) * Hg * tg * DENSIDAD;
  const kgPlaca = 2 * Wp * Hp * tp * DENSIDAD;
  const kg = kgCh + kgDiag + kgCart + kgPlaca;

  const avisos = [];
  if (Lg > 2 * medio - 20) avisos.push('Las cartelas de un mismo cordón quedan a menos de 20 mm: '
    + 'se pueden unir en una sola chapa corrida.');
  if (Lfab > 12000) avisos.push('Pasa de 12 m: si se fabrica en tramos, empalme de cordones a tope con '
    + 'penetración completa, fuera del tercio central del codal y al tresbolillo entre cordones.');

  return {
    k, p, ch, dg, cuadrada, pie, tumbada: !cuadrada && !pie, acero, fy, gM, tf, tw, chH, chB,
    hViga, Lfab, Lc, tp, h0, mitades, medio, th, dEje, s, lc,
    bd, td, tg, aw, fvw, NdUnion, Lw, solape, Lg, Hg, yBase, yTop, agCh,
    Wp, Hp, ap, anchoSec, altoSec, planos, nCh, nDiag, nCart, nCartExt, LgExt,
    kgCh, kgDiag, kgCart, kgPlaca, kg, avisos,
  };
}

/* ------------------------------------------------------------
   Primitivas de dibujo
   ------------------------------------------------------------ */
const f = v => v.toFixed(1);
const ln = (x1, y1, x2, y2, col, w = 1, extra = '') =>
  `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${col}" stroke-width="${w}"${extra}/>`;
const poli = (pts, fill, col, w = 0.8, extra = '') =>
  `<polygon points="${pts.map(q => f(q[0]) + ',' + f(q[1])).join(' ')}" fill="${fill}" stroke="${col}" stroke-width="${w}"${extra}/>`;
const rect = (x, y, w, h, fill, col, sw = 0.8, extra = '') =>
  `<rect x="${f(Math.min(x, x + w))}" y="${f(Math.min(y, y + h))}" width="${f(Math.abs(w))}" height="${f(Math.abs(h))}"`
  + ` fill="${fill}" stroke="${col}" stroke-width="${sw}"${extra}/>`;
const HALO = ' paint-order="stroke" stroke="#ffffff" stroke-width="3" stroke-linejoin="round"';
const tx = (x, y, t, tam = 9, anc = 'start', col = '#1d2733', peso = 400) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${tam}" fill="${col}" text-anchor="${anc}" font-weight="${peso}"${HALO}>${esc(t)}</text>`;
const txV = (x, y, t, tam = 9, col = COTA) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${tam}" fill="${col}" text-anchor="middle" font-weight="600"`
  + ` transform="rotate(-90 ${f(x)} ${f(y)})"${HALO}>${esc(t)}</text>`;
const EJE_RAYA = ' stroke-dasharray="10 3 2 3"';

function cotaH(x1, x2, y, t, tam = 9) {
  return ln(x1, y, x2, y, COTA, 0.8) + ln(x1, y - 4, x1, y + 4, COTA, 0.8) + ln(x2, y - 4, x2, y + 4, COTA, 0.8)
    + tx((x1 + x2) / 2, y - 3, t, tam, 'middle', COTA, 600);
}
function cotaV(x, y1, y2, t, tam = 9, lado = -1) {
  return ln(x, y1, x, y2, COTA, 0.8) + ln(x - 4, y1, x + 4, y1, COTA, 0.8) + ln(x - 4, y2, x + 4, y2, COTA, 0.8)
    + txV(x + lado * 4, (y1 + y2) / 2, t, tam);
}
const titulo = (x, y, t) => tx(x, y, t, 10.5, 'start', '#1d2733', 700);

/* Sección de un IPE de cordón: alma vertical (de canto) u horizontal. */
function ipe(cx, cy, g, sc, almaVertical) {
  const H = g.chH * sc, B = g.chB * sc, tf = g.tf * sc, tw = g.tw * sc;
  const pts = almaVertical
    ? [[-B / 2, -H / 2], [B / 2, -H / 2], [B / 2, -H / 2 + tf], [tw / 2, -H / 2 + tf], [tw / 2, H / 2 - tf],
       [B / 2, H / 2 - tf], [B / 2, H / 2], [-B / 2, H / 2], [-B / 2, H / 2 - tf], [-tw / 2, H / 2 - tf],
       [-tw / 2, -H / 2 + tf], [-B / 2, -H / 2 + tf]]
    : [[-H / 2, -B / 2], [-H / 2 + tf, -B / 2], [-H / 2 + tf, -tw / 2], [H / 2 - tf, -tw / 2], [H / 2 - tf, -B / 2],
       [H / 2, -B / 2], [H / 2, B / 2], [H / 2 - tf, B / 2], [H / 2 - tf, tw / 2], [-H / 2 + tf, tw / 2],
       [-H / 2 + tf, B / 2], [-H / 2, B / 2]];
  return poli(pts.map(([a, b]) => [cx + a, cy + b]), '#dfe5ec', ACERO, 0.9);
}

/* Angular en L con el vértice en (x, y); sx, sy dan hacia dónde salen las alas. */
function angular(x, y, b, t, sx, sy, fill = '#dfe5ec', col = ACERO) {
  return poli([[x, y], [x + sx * b, y], [x + sx * b, y + sy * t], [x + sx * t, y + sy * t],
               [x + sx * t, y + sy * b], [x, y + sy * b]], fill, col, 0.9);
}

/* ------------------------------------------------------------
   Vista general, con el codal partido por el centro
   ------------------------------------------------------------ */
function vistaGeneral(g, X0, Y0, ancho) {
  const tramo = 4;                                 // medios recuadros que se ven a cada lado
  const corte = 46;
  let sc = (ancho - corte - 84) / (2 * tramo * g.medio + 2 * g.tp);
  sc = Math.min(sc, 100 / g.k.h);
  const Hs = g.k.h * sc;
  const yc = Y0 + 34 + Hs / 2;                     // eje del codal
  const yE = sgn => yc + sgn * g.h0 / 2 * sc;      // eje de cada cordón
  const xL = X0 + 70;                              // cara exterior de la placa izquierda
  const anchoTramo = (g.tp + tramo * g.medio) * sc;
  const xR = xL + 2 * anchoTramo + corte;          // cara exterior de la placa derecha
  /* de mm a pantalla: posición a lo largo del codal desde la cara exterior izquierda */
  const px = pos => pos <= g.tp + tramo * g.medio + 1e-6 ? xL + pos * sc
    : xR - (g.Lfab - pos) * sc;
  let s = '';
  const nomVista = g.tumbada ? 'Planta' : g.pie ? 'Alzado' : 'Alzado de una cara (las cuatro son iguales)';
  s += titulo(X0, Y0 + 12, `${nomVista} · escala gráfica, partido por el centro`);

  const tramoDe = (a, b) => { // dibuja entre dos posiciones a lo largo (mm), ya dentro de una mitad
    let t = '';
    /* cordones: banda de su ancho, del borde exterior hacia dentro */
    [-1, 1].forEach(sg => {
      const yOut = yc + sg * g.k.h / 2 * sc, yIn = yc + sg * (g.k.h / 2 - g.chB) * sc;
      t += rect(px(a), yOut, px(b) - px(a), yIn - yOut, '#dfe5ec', ACERO, 0.9);
      if (!g.cuadrada) t += ln(px(a), yE(sg), px(b), yE(sg), ACERO, 0.5, ' stroke-opacity=".6"');
    });
    return t;
  };
  const mitadIzq = [g.tp, g.tp + tramo * g.medio];
  const mitadDer = [g.Lfab - g.tp - tramo * g.medio, g.Lfab - g.tp];
  s += tramoDe(...mitadIzq) + tramoDe(...mitadDer);

  /* placas de testa */
  [[0, g.tp], [g.Lfab - g.tp, g.Lfab]].forEach(([a, b]) => {
    const hp = (g.pie ? g.Hp : g.cuadrada ? g.Hp : g.Wp) * sc;
    s += rect(px(a), yc - hp / 2, Math.max(px(b) - px(a), 2), hp, '#c9d3de', ACERO, 0.9);
  });

  /* nudos y diagonales: nudo i en el cordón de abajo si i es par */
  const nudo = i => ({ pos: g.tp + i * g.medio, sg: i % 2 === 0 ? 1 : -1 });
  const visibles = [];
  for (let i = 0; i <= tramo; i++) visibles.push(i);
  for (let i = g.mitades - tramo; i <= g.mitades; i++) visibles.push(i);
  const yN = sg => yE(sg);
  visibles.forEach(i => {
    const { pos, sg } = nudo(i);
    /* cartela: rectángulo hacia dentro del recuadro */
    const y1 = yN(sg) - sg * g.yBase * sc, y2 = yN(sg) - sg * g.yTop * sc;
    const x1 = i === 0 ? px(pos) : i === g.mitades ? px(pos) - g.LgExt * sc : px(pos) - g.Lg / 2 * sc;
    const lg = i === 0 || i === g.mitades ? g.LgExt : g.Lg;
    s += rect(x1, y1, lg * sc, y2 - y1, '#f3e3cf', CARTELA, 0.8);
  });
  for (let i = 0; i < g.mitades; i++) {
    if (!(visibles.includes(i) && visibles.includes(i + 1))) continue;
    const A = nudo(i), B = nudo(i + 1);
    const ax = px(A.pos), ay = yN(A.sg), bx = px(B.pos), by = yN(B.sg);
    const L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
    const sp = g.s * sc, wv = g.bd / 2 * sc;
    const p1 = [ax + ux * sp, ay + uy * sp], p2 = [bx - ux * sp, by - uy * sp];
    s += poli([[p1[0] - uy * wv, p1[1] + ux * wv], [p2[0] - uy * wv, p2[1] + ux * wv],
               [p2[0] + uy * wv, p2[1] - ux * wv], [p1[0] + uy * wv, p1[1] - ux * wv]],
              '#d4e8dc', DIAG, 0.8);
  }
  /* ejes y nudos */
  [-1, 1].forEach(sg => {
    s += ln(px(mitadIzq[0]), yE(sg), px(mitadIzq[1]), yE(sg), EJE, 0.6, EJE_RAYA);
    s += ln(px(mitadDer[0]), yE(sg), px(mitadDer[1]), yE(sg), EJE, 0.6, EJE_RAYA);
  });
  visibles.forEach(i => { const { pos, sg } = nudo(i); s += `<circle cx="${f(px(pos))}" cy="${f(yN(sg))}" r="1.8" fill="${DIAG}"/>`; });

  /* línea de rotura */
  const xc1 = px(mitadIzq[1]) + 6, xc2 = px(mitadDer[0]) - 6;
  [xc1, xc2].forEach(xx => {
    const y1 = yc - Hs / 2 - 8, y2 = yc + Hs / 2 + 8, ym = yc;
    s += `<polyline points="${f(xx)},${f(y1)} ${f(xx)},${f(ym - 6)} ${f(xx - 5)},${f(ym - 1)} ${f(xx + 5)},${f(ym + 1)} ${f(xx)},${f(ym + 6)} ${f(xx)},${f(y2)}" fill="none" stroke="#1d2733" stroke-width="0.8"/>`;
  });

  /* cotas */
  const yInf = yc + Hs / 2 + 18;
  for (let i = 0; i < tramo; i++) {
    const a = px(nudo(i).pos), b = px(nudo(i + 1).pos);
    s += cotaH(a, b, yInf, n1(g.medio), 8);
  }
  s += cotaH(px(g.tp), px(g.Lfab - g.tp), yInf + 18,
    `cordones: ${g.mitades} × ${n1(g.medio)} = ${n0(g.Lc)} mm entre placas`, 9);
  s += cotaH(px(0), px(g.Lfab), yInf + 38, `longitud total de fabricación ${n0(g.Lfab)} mm, con las placas de testa`, 9.5);
  s += cotaV(xL - 46, yc - Hs / 2, yc + Hs / 2, n0(g.k.h), 9);
  s += cotaV(xL - 22, yE(-1), yE(1), 'h0 ' + n0(g.h0), 8.5);
  /* ángulo y rótulos */
  const A0 = nudo(0), B0 = nudo(1);
  s += tx(px(B0.pos) + 6, (yN(A0.sg) + yN(B0.sg)) / 2 + 3, `${n1(g.th * 180 / Math.PI)}°`, 8.5, 'start', DIAG, 700);
  return { svg: s, alto: yInf + 46 - Y0 };
}

/* ------------------------------------------------------------
   Sección transversal
   ------------------------------------------------------------ */
function seccion(g, X0, Y0, W, H) {
  let s = titulo(X0, Y0 + 12, 'Sección A-A, por un recuadro');
  const k = g.k;
  const ancho = g.cuadrada ? k.h : g.pie ? g.chH : k.h;
  const alto = g.cuadrada ? k.h : g.pie ? k.h : g.chH + 2 * g.tg + 2 * g.bd;
  const sc = Math.min((W - 90) / ancho, (H - 70) / alto);
  const cx = X0 + W / 2, cy = Y0 + 40 + (H - 40) / 2;
  if (g.tumbada) {
    const yTopFl = cy - g.chH / 2 * sc;
    [-1, 1].forEach(sg => { s += ipe(cx + sg * g.h0 / 2 * sc, cy, g, sc, true); });
    /* cartelas y diagonal sobre las alas de arriba (y abajo con dos planos) */
    const caras = g.planos > 1 ? [-1, 1] : [-1];
    caras.forEach(sv => {
      const yFl = cy + sv * g.chH / 2 * sc;
      [-1, 1].forEach(sg => {
        const xIn = cx + sg * (g.h0 / 2 - g.yTop) * sc, xOut = cx + sg * (g.h0 / 2 - g.yBase) * sc;
        s += rect(Math.min(xIn, xOut), yFl, Math.abs(xOut - xIn), sv * g.tg * sc, '#f3e3cf', CARTELA, 0.8);
      });
      /* la diagonal cortada en sesgo: su ala tendida y el ala que sube */
      const yD = yFl + sv * g.tg * sc;
      const L = (g.h0 - 2 * g.s * Math.sin(g.th)) * sc;
      s += rect(cx - L / 2, yD, L, sv * g.td * sc, '#d4e8dc', DIAG, 0.8);
      s += rect(cx - L / 2, yD, L, sv * g.bd * sc, 'none', DIAG, 0.6, ' stroke-dasharray="3 2"');
    });
    s += cotaH(cx - k.h / 2 * sc, cx + k.h / 2 * sc, yTopFl - (g.tg + g.bd) * sc - 22, `ancho ${n0(k.h)}`);
    s += cotaH(cx - g.h0 / 2 * sc, cx + g.h0 / 2 * sc, cy + g.chH / 2 * sc + (g.planos > 1 ? (g.tg + g.bd) * sc : 0) + 18,
      `h0 ${n0(g.h0)} entre ejes`);
    s += cotaV(cx - k.h / 2 * sc - 16, cy - g.chH / 2 * sc, cy + g.chH / 2 * sc, n0(g.chH));
    s += tx(cx, cy + 3, `2 ${g.ch.nom}`, 9, 'middle', ACERO, 700);
    s += tx(cx, yTopFl - (g.tg + g.bd) * sc - 4, `${g.dg.nom} sobre cartela de ${g.tg} mm`, 8.5, 'middle', DIAG, 600);
  } else if (g.pie) {
    [-1, 1].forEach(sg => { s += ipe(cx, cy + sg * g.h0 / 2 * sc, g, sc, false); });
    [-1, 1].forEach(sg => {
      const y1 = cy + sg * (g.h0 / 2 - g.yBase) * sc, y2 = cy + sg * (g.h0 / 2 - g.yTop) * sc;
      s += rect(cx - g.tg / 2 * sc, y1, g.tg * sc, y2 - y1, '#f3e3cf', CARTELA, 0.8);
    });
    const L = (g.h0 - 2 * g.s * Math.sin(g.th)) * sc;
    s += rect(cx + g.tg / 2 * sc, cy - L / 2, g.td * sc, L, '#d4e8dc', DIAG, 0.8);
    s += rect(cx + g.tg / 2 * sc, cy - L / 2, g.bd * sc, L, 'none', DIAG, 0.6, ' stroke-dasharray="3 2"');
    s += cotaV(cx - g.chH / 2 * sc - 18, cy - k.h / 2 * sc, cy + k.h / 2 * sc, `canto ${n0(k.h)}`);
    s += cotaV(cx + g.chH / 2 * sc + 18, cy - g.h0 / 2 * sc, cy + g.h0 / 2 * sc, `h0 ${n0(g.h0)}`, 9, 1);
    s += cotaH(cx - g.chH / 2 * sc, cx + g.chH / 2 * sc, cy - k.h / 2 * sc - 10, n0(g.chH));
    s += tx(cx - 10, cy + 3, `${g.dg.nom}`, 8.5, 'end', DIAG, 600);
  } else {
    const b = g.ch.b * sc, t = g.tf * sc, Hh = k.h / 2 * sc;
    s += rect(cx - Hh, cy - Hh, 2 * Hh, 2 * Hh, 'none', EJE, 0.6, ' stroke-dasharray="4 3"');
    s += angular(cx - Hh, cy - Hh, b, t, 1, 1) + angular(cx + Hh, cy - Hh, b, t, -1, 1)
      + angular(cx - Hh, cy + Hh, b, t, 1, -1) + angular(cx + Hh, cy + Hh, b, t, -1, -1);
    /* cartelas en las cuatro caras, por fuera de las alas */
    const tg = g.tg * sc;
    s += rect(cx - Hh + 10 * sc, cy - Hh - tg, 2 * Hh - 20 * sc, tg, 'none', CARTELA, 0.7, ' stroke-dasharray="3 2"');
    s += cotaH(cx - Hh, cx + Hh, cy - Hh - tg - 14, `canto ${n0(k.h)}`);
    const e = g.ch.e * 10 * sc;
    s += cotaH(cx - Hh + e, cx + Hh - e, cy + Hh + 18, `h0 ${n0(g.h0)} entre ejes de angulares`);
    s += tx(cx, cy + 3, `4 ${g.ch.nom}`, 9, 'middle', ACERO, 700);
    s += tx(cx, cy + 16, `diagonales ${g.dg.nom} en las 4 caras`, 8.5, 'middle', DIAG, 600);
  }
  return s;
}

/* ------------------------------------------------------------
   Detalle de un nudo
   ------------------------------------------------------------ */
function detalleNudo(g, X0, Y0, W, H) {
  let s = titulo(X0, Y0 + 12, 'Detalle de nudo (todos iguales)');
  s += tx(X0, Y0 + 25, 'Los ejes de las diagonales se cortan en el eje del cordón.', 8, 'start', '#5b6b7c');
  const u = [Math.cos(g.th), Math.sin(g.th)], nv = [-Math.sin(g.th), Math.cos(g.th)], w = g.bd / 2;
  const yOut = g.cuadrada ? -g.ch.e * 10 : -g.chB / 2, yIn = yOut + (g.cuadrada ? g.ch.b : g.chB);
  const hasta = g.s + g.solape + Math.max(40, 0.5 * g.solape);
  const largo = Math.max(g.Lg / 2 + 40, hasta * u[0] + w + 10);
  const yLo = Math.min(yOut, g.yBase), yHi = Math.max(g.yTop, hasta * u[1] + w * u[0]);
  const sc = Math.min((W - 170) / (2 * largo), (H - 78) / (yHi - yLo));
  const cx = X0 + 72 + largo * sc, y0 = Y0 + 34 + yHi * sc;      // nudo
  const Y = y => y0 - y * sc, Xp = x => cx + x * sc;
  /* cordón, visto en la cara de la celosía */
  s += rect(Xp(-largo), Y(yIn), 2 * largo * sc, (yIn - yOut) * sc, '#dfe5ec', ACERO, 0.9);
  s += ln(Xp(-largo - 8), Y(0), Xp(largo + 8), Y(0), EJE, 0.6, EJE_RAYA);
  /* cartela */
  s += rect(Xp(-g.Lg / 2), Y(g.yTop), g.Lg * sc, (g.yTop - g.yBase) * sc, '#f3e3cf', CARTELA, 1);
  [-1, 1].forEach(sg => {
    const P = (t, o) => [Xp(sg * (t * u[0] + o * nv[0])), Y(t * u[1] + o * nv[1])];
    s += poli([P(g.s, -w), P(hasta, -w), P(hasta, w), P(g.s, w)], '#d4e8dc', DIAG, 0.9);
    [-w, w].forEach(o => { const [a1, b1] = P(g.s, o), [a2, b2] = P(g.s + g.solape, o); s += ln(a1, b1, a2, b2, '#c0392b', 2.2); });
    s += ln(...P(0, 0), ...P(hasta + 15, 0), EJE, 0.5, EJE_RAYA);
  });
  s += `<circle cx="${f(Xp(0))}" cy="${f(Y(0))}" r="2.5" fill="${DIAG}"/>`;
  /* rótulos a los lados, con línea de referencia */
  const ref = (x1, y1, x2, y2, t1, t2, col, anc) => ln(x1, y1, x2, y2, col, 0.6)
    + tx(x2 + (anc === 'end' ? -3 : 3), y2 - 2, t1, 8.5, anc, col, 700) + (t2 ? tx(x2 + (anc === 'end' ? -3 : 3), y2 + 9, t2, 8.5, anc, col, 700) : '');
  const [wx, wy] = [Xp(-((g.s + g.solape / 2) * u[0] - w * nv[0] * -1)), Y((g.s + g.solape / 2) * u[1] + w * nv[1])];
  s += ref(wx, wy, X0 + 70, wy - 10, `solape ${n0(g.solape)}`, `a${g.aw} a cada lado`, '#c0392b', 'end');
  const [dx, dy] = [Xp(hasta * u[0] * 0.92), Y(hasta * u[1] * 0.92)];
  s += ref(dx, dy, Xp(largo) + 8, Y(yHi) + 6, g.dg.nom, `fin a ${n0(g.s)} del nudo`, DIAG, 'start');
  s += ref(Xp(g.Lg / 2 - 10), Y(g.yTop - 12), Xp(largo) + 8, Y(g.yTop) + 30, `cartela ${g.tg} mm`, `a${g.agCh} al cordón`, CARTELA, 'start');
  s += ref(Xp(-largo + 10), Y((yIn + yOut) / 2), X0 + 70, Y((yIn + yOut) / 2) + 12, g.ch.nom, '', ACERO, 'end');
  s += tx(Xp(0), Y(g.s * u[1] + w * nv[1]) - 5, `hueco ≥ ${HUECO}`, 8, 'middle', COTA, 600);
  /* cotas */
  s += cotaH(Xp(-g.Lg / 2), Xp(g.Lg / 2), Y(yLo) + 14, n0(g.Lg));
  s += cotaV(Xp(-g.Lg / 2) - 12, Y(g.yBase), Y(g.yTop), n0(g.Hg), 8.5, -1);
  return s;
}

/* ------------------------------------------------------------
   Placa de testa
   ------------------------------------------------------------ */
function placaTesta(g, X0, Y0, W, H) {
  let s = titulo(X0, Y0 + 12, 'Placa de testa (las dos iguales)');
  const sc = Math.min((W - 80) / g.Wp, (H - 60) / g.Hp);
  const cx = X0 + W / 2 - 10, cy = Y0 + 24 + (H - 30) / 2;
  s += rect(cx - g.Wp / 2 * sc, cy - g.Hp / 2 * sc, g.Wp * sc, g.Hp * sc, '#eef1f5', ACERO, 1);
  /* la huella de los cordones */
  if (g.cuadrada) {
    const Hh = g.k.h / 2 * sc, b = g.ch.b * sc, t = g.tf * sc;
    s += angular(cx - Hh, cy - Hh, b, t, 1, 1, 'none') + angular(cx + Hh, cy - Hh, b, t, -1, 1, 'none')
      + angular(cx - Hh, cy + Hh, b, t, 1, -1, 'none') + angular(cx + Hh, cy + Hh, b, t, -1, -1, 'none');
  } else {
    [-1, 1].forEach(sg => {
      const g2 = g.tumbada ? ipe(cx + sg * g.h0 / 2 * sc, cy, g, sc, true) : ipe(cx, cy + sg * g.h0 / 2 * sc, g, sc, false);
      s += g2.replace('fill="#dfe5ec"', 'fill="none"');
    });
  }
  s += cotaH(cx - g.Wp / 2 * sc, cx + g.Wp / 2 * sc, cy - g.Hp / 2 * sc - 10, n0(g.Wp));
  s += cotaV(cx + g.Wp / 2 * sc + 14, cy - g.Hp / 2 * sc, cy + g.Hp / 2 * sc, n0(g.Hp), 9, 1);
  s += tx(cx, cy + g.Hp / 2 * sc + 16, `chapa de ${g.tp} mm · cordones soldados a${g.ap} en todo su contorno`, 8.5, 'middle', '#1d2733', 600);
  return s;
}

/* ------------------------------------------------------------
   La hoja de un codal
   ------------------------------------------------------------ */
export function planoCelosia(pieza, m) {
  const { marca, nivel, x, c } = pieza;
  const g = despieceCelosia(c, x, m);
  const W = 760;
  const gen = vistaGeneral(g, 0, 0, W);
  const yB = gen.alto + 8, hB = 212;
  const yC = yB + hB + 6, hC = 148;
  let svg = gen.svg;
  svg += ln(0, yB - 4, W, yB - 4, '#c2ccd8', 0.6);
  svg += seccion(g, 0, yB, 330, hB);
  svg += ln(336, yB, 336, yB + hB, '#c2ccd8', 0.6);
  svg += detalleNudo(g, 342, yB, W - 342, hB);
  svg += ln(0, yC - 4, W, yC - 4, '#c2ccd8', 0.6);
  svg += placaTesta(g, 0, yC, 330, hC);
  svg += ln(336, yC, 336, yC + hC, '#c2ccd8', 0.6);
  svg += datosTaller(g, 350, yC, W - 350);
  const alto = yC + hC;

  const posicion = g.cuadrada ? 'celosía cuadrada' : g.pie ? 'celosía plana de pie' : 'celosía plana tumbada';
  const ud = c.n;
  const filas = [
    ['C', 'Cordón', g.ch.nom, g.nCh, n0(g.Lc), g.kgCh],
    ['D', 'Diagonal', g.dg.nom, g.nDiag, n0(g.lc), g.kgDiag],
    ['K', 'Cartela', `chapa ${g.tg} · ${n0(g.Lg)} × ${n0(g.Hg)}; en los extremos ${n0(g.LgExt)} × ${n0(g.Hg)}`, `${g.nCart} + ${g.nCartExt}`, '—', g.kgCart],
    ['T', 'Placa de testa', `chapa ${g.tp} · ${n0(g.Wp)} × ${n0(g.Hp)}`, 2, '—', g.kgPlaca],
  ];
  let h = `<h2>Plano de taller ${esc(marca)} · codal de celosía que cruza ${esc(c.direccion)}${nivel ? ' · ' + esc(nivel) : ''}</h2>`;
  h += `<p><b>${esc(g.k.nom)}</b>, ${posicion} · ${ud} ${ud > 1 ? 'unidades iguales' : 'unidad'} · luz del recinto ${n0(c.longitud * 1000)} mm`
    + (g.hViga ? `, menos la viga de reparto (${n0(g.hViga)} mm) a cada lado y ${HOLGURA} mm de calzos` : '')
    + ` · acero ${g.acero.nom} · cotas en mm</p>`;
  h += `<figure class="fig plano-taller"><svg viewBox="0 0 ${W} ${Math.ceil(alto)}" preserveAspectRatio="xMidYMid meet">${svg}</svg></figure>`;
  h += `<table class="tabla-informe ajustada"><tr><th>Marca</th><th>Pieza</th><th>Perfil o chapa</th>`
    + `<th>N.º por codal</th><th>Corte (mm), recto</th><th>kg por codal</th></tr>`
    + filas.map(r => `<tr><td>${esc(marca)}-${r[0]}</td><td>${r[1]}</td><td>${esc(r[2])}</td><td>${r[3]}</td>`
      + `<td>${r[4]}</td><td>${n0(r[5])}</td></tr>`).join('')
    + `<tr><td></td><td colspan="4"><b>Un codal</b> (${n1(g.kg / (g.Lfab / 1000))} kg/m; el catálogo cuenta ${n1(g.k.kg)} kg/m)</td><td><b>${n0(g.kg)}</b></td></tr>`
    + (ud > 1 ? `<tr><td></td><td colspan="4"><b>Los ${ud} codales ${esc(marca)}</b></td><td><b>${n0(g.kg * ud)}</b></td></tr>` : '')
    + `</table>`;
  const notas = [
    `Comprobar en obra la luz entre vigas de reparto antes de cortar: la longitud total deja ${HOLGURA} mm a cada lado para calzos. Paso de nudos igual al del cálculo o menor (catálogo: ${n0(g.k.a / 2)} mm).`,
    `Soldadura de cada extremo de diagonal: dos cordones laterales a${g.aw} de ${n0(g.solape)} mm, para su resistencia a pandeo, ${n1(g.NdUnion)} kN (el proyecto le pide ${n1(c.pandeo.enN && c.pandeo.enN.Nd || 0)} kN); `
      + `fvw = fu/(√3·βw·γM) = ${n0(g.acero.fu)}/(√3·${g.acero.bw.toFixed(2).replace('.', ',')}·${g.gM.toFixed(2).replace('.', ',')}) = ${n1(g.fvw)} MPa, EN 1993-1-8, 4.5.3.3.`,
    (g.tumbada ? `Tumbada: cordones con el alma vertical; cartelas y diagonales sobre las alas de arriba${g.planos > 1 ? ' y de abajo' : ''}. `
      : g.pie ? 'De pie: cordones arriba y abajo con el alma horizontal; cartelas de pie sobre el alma, en el plano medio. '
      : 'Las cuatro caras llevan cartelas y diagonales iguales. ')
      + 'Cartelas y placas de testa, de dimensionado constructivo; la unión de la placa a la viga no está calculada.',
    ...g.avisos,
  ];
  h += `<ul class="nota">${notas.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
  return h;
}

function datosTaller(g, X0, Y0, W) {
  let s = titulo(X0, Y0 + 12, 'Datos de fabricación');
  const filas = [
    ['Longitud total', `${n0(g.Lfab)} mm`],
    ['Cordones', `${g.nCh} ${g.ch.nom} de ${n0(g.Lc)} mm`],
    ['Paso de nudos', `${n1(g.medio)} mm alternos (a = ${n1(2 * g.medio)})`],
    ['Ángulo diagonal', `${n1(g.th * 180 / Math.PI)}° con el cordón`],
    ['Diagonales', `${g.nDiag} ${g.dg.nom} de ${n0(g.lc)} mm`],
    ['Fin de diagonal', `a ${n0(g.s)} mm del nudo, por su eje`],
    ['Cartelas', `${g.nCart} de ${n0(g.Lg)} × ${n0(g.Hg)} × ${g.tg} + ${g.nCartExt} de ${n0(g.LgExt)}`],
    ['Soldadura diagonal', `a${g.aw} · 2 × ${n0(g.solape)} mm por extremo`],
    ['Placas de testa', `2 de ${n0(g.Wp)} × ${n0(g.Hp)} × ${g.tp}`],
    ['Peso de un codal', `${n0(g.kg)} kg`],
  ];
  filas.forEach(([a, b], i) => {
    const y = Y0 + 28 + i * 12;
    s += tx(X0, y, a, 9, 'start', '#5b6b7c', 400) + tx(X0 + 125, y, b, 9, 'start', '#1d2733', 700);
  });
  return s;
}

/** Todas las hojas: el cuerpo de cada una, para envolver con la cabecera de la obra. */
export function hojasPlanosCelosia(F, m) {
  return piezasCelosia(F).map(p => planoCelosia(p, m));
}
