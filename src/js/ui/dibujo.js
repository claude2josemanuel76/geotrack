/* ============================================================
   HINCA Suite · Dibujo de la sección transversal
   ------------------------------------------------------------
   Se redibuja en cada cambio: es la comprobación visual de que
   lo tecleado es lo que se quiere calcular.
   ============================================================ */

import { terrenoDe, alturaTerreno } from '../core/calculo.js';
import { abajo } from '../core/formato.js';

const NS = 'http://www.w3.org/2000/svg';

/* Tonos de relleno según el comportamiento del estrato. */
export const COLOR_GRAN = ['#efe0b4', '#e6d39c', '#dcc584', '#d2b76d'];
export const COLOR_COH  = ['#d9cfc2', '#cbbfae', '#bdaf9a', '#b0a087'];

const el = (t, a = {}, padre = null) => {
  const n = document.createElementNS(NS, t);
  for (const k in a) if (a[k] !== null && a[k] !== undefined) n.setAttribute(k, a[k]);
  if (padre) padre.appendChild(n);
  return n;
};

const texto = (padre, x, y, s, a = {}) => {
  const n = el('text', { x, y, 'font-size': a.tam || 11, fill: a.color || '#33404f',
    'text-anchor': a.anc || 'start', 'font-weight': a.peso || 400, ...a.extra }, padre);
  n.textContent = s;
  return n;
};

/**
 * @param {SVGElement} svg  destino
 * @param {object} m        modelo del proyecto
 * @param {object|null} R   resultado del cálculo (para D y los esfuerzos)
 */
export function dibujarSeccion(svg, m, R) {
  svg.textContent = '';

  const W = 900, A = 560;
  const izq = 86, der = 86, arr = 54, aba = 46;
  const xMuro = 452;
  const anchoIzq = xMuro - izq, anchoDer = W - der - xMuro;

  const H = Math.max(+m.geom.H || 0, 0.1);
  /* La hinca es la del elemento adoptado: con carriles no es la de la pantalla. */
  const esCarril = !!(R && R.elemento === 'carril' && R.mejorCarril);
  const D = R && R.D != null ? R.D
          : (R && R.gob ? R.gob.tab.D : Math.max(0.5 * H, 1));
  const espesores = (m.estratos || []).reduce((s, e) => s + (+e.e || 0), 0);
  const zMax = Math.max(H + D + Math.max(0.6, 0.12 * H), espesores, H + 1.2);

  const alto = A - arr - aba;
  /* Terreno del trasdós: si sube por encima de la coronación hace falta sitio
     arriba. Se busca la escala con la que cabe lo que asoma en el ancho del
     dibujo (dos pasadas: la altura depende del ancho, y el ancho de la escala). */
  const T = m.tipo === 'foso' ? terrenoDe({}) : terrenoDe(m.geom);
  let hTop = 0;
  for (let k = 0; k < 2; k++) {
    const e = alto / (zMax + hTop);
    hTop = Math.min(alturaTerreno(T, anchoIzq / e), 0.6 * zMax);
  }
  const escV = alto / (zMax + hTop);                // px por metro
  const y0 = arr + hTop * escV;                    // coronación del terreno retenido
  const yz = z => y0 + z * escV;                   // profundidad (m) → pixel
  /* la superficie del trasdós, de la pantalla hacia fuera */
  const ySup = x => y0 - Math.min(alturaTerreno(T, (xMuro - x) / escV), hTop) * escV;

  const yFondo = yz(H);
  const yPunta = yz(H + D);

  /* ---------- estratos ---------- */
  let z = 0, iG = 0, iC = 0;
  const capas = [];
  (m.estratos || []).forEach(s => {
    const e = Math.max(+s.e || 0, 0);
    if (e <= 0) return;
    const z1 = z, z2 = Math.min(z + e, zMax);
    /* el color de la ficha del suelo, si lo tiene; si no, el de su comportamiento */
    const color = s.color || (s.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length]
                                             : COLOR_GRAN[iG++ % COLOR_GRAN.length]);
    capas.push({ ...s, z1, z2, color });
    z += e;
  });
  if (z < zMax && capas.length) {                  // el último estrato se prolonga hasta el fondo
    capas[capas.length - 1].z2 = zMax;
  }

  const gSuelo = el('g', {}, svg);
  capas.forEach(c => {
    const yA = yz(c.z1), yB = yz(c.z2);
    /* trasdós: toda la altura */
    el('rect', { x: izq, y: yA, width: anchoIzq, height: Math.max(yB - yA, 0),
                 fill: c.color, stroke: '#9c8f76', 'stroke-width': .6 }, gSuelo);
    /* intradós: solo por debajo del fondo de excavación */
    if (c.z2 > H) {
      const yA2 = Math.max(yA, yFondo);
      el('rect', { x: xMuro, y: yA2, width: anchoDer, height: Math.max(yB - yA2, 0),
                   fill: c.color, stroke: '#9c8f76', 'stroke-width': .6 }, gSuelo);
    }
    if (yB - yA > 13) {
      texto(gSuelo, izq + 6, (yA + yB) / 2 + 4, c.n || 'Estrato',
            { tam: 10.5, color: '#5b5141' });
    }
  });

  /* lo que asoma por encima de la coronación: talud, berma, meseta */
  if (hTop > 0 && capas.length) {
    const pts = [];
    for (let x = xMuro; x >= izq - 0.1; x -= 4) pts.push(`${x.toFixed(1)},${ySup(x).toFixed(1)}`);
    pts.push(`${izq},${y0}`, `${xMuro},${y0}`);
    el('polygon', { points: pts.join(' '), fill: capas[0].color, stroke: '#9c8f76', 'stroke-width': .6 }, gSuelo);
  }

  /* hueco de la excavación */
  el('rect', { x: xMuro, y: y0, width: anchoDer, height: yFondo - y0, fill: '#f6f8fa' }, svg);

  /* ---------- agua ---------- */
  const nivelAgua = (zn, x1, x2, lado) => {
    if (zn === null || zn === undefined || !(zn >= 0) || zn > zMax) return;
    const y = yz(zn);
    el('line', { x1, y1: y, x2, y2: y, stroke: '#2a7fb8', 'stroke-width': 1.3,
                 'stroke-dasharray': '7 4' }, svg);
    const xs = lado === 'izq' ? x1 + 16 : x2 - 26;
    const g = el('g', {}, svg);
    el('path', { d: `M${xs} ${y - 8} l10 0 l-5 8 z`, fill: '#2a7fb8' }, g);
    el('line', { x1: xs - 4, y1: y - 8, x2: xs + 14, y2: y - 8, stroke: '#2a7fb8', 'stroke-width': 1.3 }, g);
  };
  if (!m.agua.sinAgua) {
    nivelAgua(+m.agua.nfT, izq, xMuro, 'izq');
    if (+m.agua.nfI >= 0) nivelAgua(H + +m.agua.nfI, xMuro, W - der, 'der');
  }

  /* ---------- sobrecarga ---------- */
  const q = +m.cargas.q || 0;
  if (q > 0) {
    /* las flechas siguen la superficie del terreno */
    const g = el('g', {}, svg);
    const tope = [];
    for (let x = izq + 10; x < xMuro - 8; x += 26) {
      const ys = ySup(x);
      el('line', { x1: x, y1: ys - 20, x2: x, y2: ys - 3, stroke: '#4a5c70', 'stroke-width': 1.1 }, g);
      el('path', { d: `M${x - 3} ${ys - 8} L${x} ${ys - 2} L${x + 3} ${ys - 8} z`, fill: '#4a5c70' }, g);
      tope.push(`${x},${ys - 20}`);
    }
    if (tope.length > 1) el('polyline', { points: tope.join(' '), fill: 'none', stroke: '#4a5c70', 'stroke-width': 1.1 }, g);
    texto(g, izq, ySup(izq + 10) - 26, `q = ${q} kPa`, { tam: 11, peso: 600, color: '#3b4a5c' });
  }

  /* ---------- pantalla ---------- */
  el('rect', { x: xMuro - 5, y: y0, width: 10, height: yPunta - y0,
               fill: esCarril ? '#8a6a3c' : '#4a5a6a', stroke: '#2b3642', 'stroke-width': 1 }, svg);
  /* la parte hincada, más clara */
  el('rect', { x: xMuro - 5, y: yFondo, width: 10, height: yPunta - yFondo,
               fill: '#ffffff', 'fill-opacity': .22 }, svg);

  /* ---------- cuña activa ----------
     El plano por el que el terreno rompería: arranca en la punta y sube con
     45° + φ′/2. Es la referencia de la longitud libre de los tirantes, así
     que se dibuja siempre que haya alguno. */
  const esc = escV;                              // px por metro, igual que en vertical
  const hayTirante = (m.geom.apoyos || []).some(a => a.tipo === 'anclaje');
  if (hayTirante && R && R.tirantes && R.tirantes.lista.length) {
    const th = R.tirantes.lista[0].theta * Math.PI / 180;
    const largo = Math.min((xMuro - izq) / Math.cos(th), (yPunta - y0) / Math.sin(th)) / esc;
    const g = el('g', {}, svg);
    el('line', { x1: xMuro, y1: yPunta,
                 x2: xMuro - largo * Math.cos(th) * esc,
                 y2: yPunta - largo * Math.sin(th) * esc,
                 stroke: '#8a94a3', 'stroke-width': 1.1,
                 'stroke-dasharray': '9 4 2 4' }, g);
    texto(g, xMuro - largo * Math.cos(th) * esc + 6,
          yPunta - largo * Math.sin(th) * esc + 14,
          'cuña activa 45° + φ′/2 = ' + R.tirantes.lista[0].theta.toFixed(0) + '°',
          { tam: 9.5, color: '#7b8694' });
  }

  /* ---------- apoyos ---------- */
  /* La viga de atado va pegada a la cara de excavación, y contra ella topan
     el codal o el tirante: se dibuja primero y el apoyo arranca de su cara
     vista, que es como se monta. */
  const atadoEn = za => (R && R.atado && R.atado.usar
    ? R.atado.niveles.find(x => !x.nula && Math.abs(x.z - za) < 0.02) : null);

  (m.geom.apoyos || []).forEach((a, i) => {
    const za = +a.z;
    if (!(za >= 0) || za > zMax) return;
    const y = yz(za);
    const g = el('g', {}, svg);
    const At = atadoEn(za);
    /* con tirantes, la pareja: dos perfiles con el hueco del tendón entre ellos, la chapa de
       anclaje sobre sus alas exteriores y la cuña que da la inclinación (3.16) */
    let xCabeza = xMuro;
    if (At) {
      const hv = Math.max(6, (At.viga.h / 1000) * esc);     // canto, a través del muro
      const bv = Math.max(5, (At.viga.b / 1000) * esc);     // ala, en vertical
      if (At.pareja) {
        const gv = Math.max(4, (At.hueco / 1000) * esc);
        [-1, 1].forEach(sg => el('rect', { x: xMuro + 5, y: sg < 0 ? y - gv / 2 - bv : y + gv / 2, width: hv, height: bv,
          fill: '#9c3d2e', 'fill-opacity': .9, stroke: '#5e1d12', 'stroke-width': 1 }, g));
        const tc = Math.max(3, (At.chapa ? At.chapa.t / 1000 : 0.025) * esc);
        const ac = Math.max(gv + 2 * bv, (At.chapa ? At.chapa.a / 1000 : 0) * esc);
        const xc = xMuro + 5 + hv;
        el('rect', { x: xc, y: y - ac / 2, width: tc, height: ac, fill: '#5e1d12' }, g);
        /* la cuña: perpendicular al tendón, apoyada en la chapa */
        const T0 = R && R.tirantes && R.tirantes.lista.find(t => Math.abs(t.z - za) < 0.02);
        const rb0 = T0 ? T0.beta * Math.PI / 180 : 0, lc = Math.max(8, gv * 1.3);
        const xw = xc + tc;
        el('path', { d: `M${xw} ${y - lc / 2} L${xw} ${y + lc / 2} L${xw + lc * Math.tan(rb0) + 4} ${y - lc / 2} Z`,
          fill: '#9c3d2e', stroke: '#5e1d12', 'stroke-width': .8 }, g);
        xCabeza = xw + 4;
        el('line', { x1: xMuro, y1: y, x2: xCabeza, y2: y, stroke: '#9c3d2e', 'stroke-width': 2 }, g);
      } else {
        el('rect', { x: xMuro + 5, y: y - bv / 2, width: hv, height: bv,
                     fill: '#9c3d2e', 'fill-opacity': .9, stroke: '#5e1d12',
                     'stroke-width': 1 }, g);
      }
    }
    if (a.tipo === 'anclaje') {
      /* Con el tirante calculado se dibuja a escala: inclinación de verdad,
         longitud libre fina y bulbo grueso. Si no cabe en la hoja se corta
         con la marca de rotura y se acota el total. */
      const T = R && R.tirantes
        && R.tirantes.lista.find(t => Math.abs(t.z - za) < 0.02);
      if (T) {
        const rb = T.beta * Math.PI / 180;
        const ux = -Math.cos(rb) * esc, uy = Math.sin(rb) * esc;    // px por metro
        const pt = Lm2 => [xMuro + ux * Lm2, y + uy * Lm2];
        const cabe = Math.min(
          (xMuro - izq - 6) / Math.max(Math.cos(rb) * esc, 1e-6),
          (A - aba - y - 6) / Math.max(Math.sin(rb) * esc, 1e-6));
        const cortado = T.Ltot > cabe + 0.01;
        const Lfin = Math.min(T.Ltot, cabe);
        const Llib = Math.min(T.Lw, Lfin);
        const [x1, y1] = pt(Llib), [x2, y2] = pt(Lfin);
        el('line', { x1: xMuro, y1: y, x2: x1, y2: y1,
                     stroke: '#9c3d2e', 'stroke-width': 2 }, g);
        if (Lfin > Llib) {
          el('line', { x1, y1, x2, y2, stroke: '#9c3d2e', 'stroke-width': 9,
                       'stroke-linecap': 'round', opacity: .55 }, g);
          el('line', { x1, y1, x2, y2, stroke: '#9c3d2e', 'stroke-width': 2 }, g);
        }
        /* placa de reparto en la cabeza (con la pareja de perfiles ya está dibujada su chapa) */
        if (!(At && At.pareja)) el('rect', { x: xMuro - 3, y: y - 9, width: 10, height: 18, fill: '#9c3d2e' }, g);
        if (cortado) {
          const nx = -uy / esc, ny = ux / esc;                      // normal unitaria
          [0, 7].forEach(d => el('line',
            { x1: x2 + nx * 7 - ux / esc * d, y1: y2 + ny * 7 - uy / esc * d,
              x2: x2 - nx * 7 - ux / esc * d, y2: y2 - ny * 7 - uy / esc * d,
              stroke: '#9c3d2e', 'stroke-width': 1.4 }, g));
        }
        const tx = texto(g, (xMuro + x2) / 2, (y + y2) / 2 - 7,
          'T' + (i + 1) + ' · ' + T.beta.toFixed(0) + '° · libre '
          + T.Lw.toFixed(1).replace('.', ',') + ' + bulbo '
          + T.Lb.toFixed(1).replace('.', ',') + ' m',
          { tam: 10, peso: 600, color: '#9c3d2e', anc: 'middle' });
        tx.setAttribute('transform',
          `rotate(${(T.beta).toFixed(1)} ${(xMuro + x2) / 2} ${(y + y2) / 2 - 7})`);
      } else {
        el('line', { x1: xMuro, y1: y, x2: xMuro - 92, y2: y + 46,
                     stroke: '#9c3d2e', 'stroke-width': 2 }, g);
        el('rect', { x: xMuro - 104, y: y + 40, width: 16, height: 14,
                     fill: '#9c3d2e', transform: `rotate(26 ${xMuro - 96} ${y + 47})` }, g);
      }
    } else {
      const x0c = xMuro + 5 + (At ? Math.max(6, (At.viga.h / 1000) * esc) : 0);
      el('line', { x1: x0c, y1: y, x2: W - der, y2: y, stroke: '#1f6f4a', 'stroke-width': 3 }, g);
      el('path', { d: `M${x0c + 10} ${y - 6} l0 12 l-10 -6 z`, fill: '#1f6f4a' }, g);
    }
    const Rk = R && R.apoyosProyecto && R.apoyosProyecto[i] ? R.apoyosProyecto[i].R : null;
    const Kc = R && R.codales && a.tipo !== 'anclaje'
      ? R.codales.niveles.find(x => !x.nula && Math.abs(x.z - za) < 0.02) : null;
    texto(g, xMuro + 18, a.tipo === 'anclaje' ? y + 16 : y - 6,
      `${a.etiqueta || ((a.tipo === 'anclaje' ? 'Tirante' : 'Codal') + ' ' + (i + 1))}`
      + ` · z ${(+za).toFixed(2).replace('.', ',')} m`
      + (Rk !== null ? ` · R ${Rk.toFixed(1).replace('.', ',')} kN/m` : '')
      + (Kc ? ` · ${Kc.perfil.nom} cada ${Kc.sep.toFixed(2).replace('.', ',')} m` : '')
      + (atadoEn(za) ? ` · atado ${atadoEn(za).viga.nom}${atadoEn(za).pareja ? ' (hueco ' + atadoEn(za).hueco + ' mm)' : ''}` : ''),
      { tam: 10.5, color: a.tipo === 'anclaje' ? '#9c3d2e' : '#1f6f4a', peso: 600 });
  });

  /* ---------- líneas de terreno ---------- */
  {
    const pts = [];
    for (let x = xMuro; x >= izq - 0.1; x -= 4) pts.push(`${x.toFixed(1)},${ySup(x).toFixed(1)}`);
    el('polyline', { points: pts.join(' '), fill: 'none', stroke: '#6b5f49', 'stroke-width': 1.6 }, svg);
  }
  /* ángulo y altura del talud, rotulados sobre él */
  if (T.forma !== 'horizontal' && T.beta > 0 && hTop > 0) {
    const x0t = xMuro - (T.forma === 'berma-talud' ? T.b : 0) * escV;
    const tx = T.forma === 'talud' ? `β = ${T.beta}°`
      : `β = ${T.beta}° · h = ${String(T.ht).replace('.', ',')} m` + (T.forma === 'berma-talud' ? ` · berma ${String(T.b).replace('.', ',')} m` : '');
    texto(svg, Math.max(izq + 4, x0t - 150), ySup(Math.max(izq + 4, x0t - 60)) + 16, tx, { tam: 10.5, peso: 600, color: '#6b5f49' });
  }
  el('line', { x1: xMuro, y1: yFondo, x2: W - der, y2: yFondo, stroke: '#6b5f49', 'stroke-width': 1.6 }, svg);

  /* ---------- acotaciones ---------- */
  const cota = (x, yA, yB, etiqueta, color = '#2f5f96') => {
    const g = el('g', {}, svg);
    el('line', { x1: x, y1: yA, x2: x, y2: yB, stroke: color, 'stroke-width': 1 }, g);
    [yA, yB].forEach(y => el('line', { x1: x - 5, y1: y, x2: x + 5, y2: y,
                                       stroke: color, 'stroke-width': 1 }, g));
    const t = texto(g, x - 7, (yA + yB) / 2 + 4, etiqueta,
                    { tam: 11, peso: 600, color, anc: 'end' });
    t.setAttribute('transform', `rotate(-90 ${x - 7} ${(yA + yB) / 2 + 4})`);
    return g;
  };
  cota(W - der + 26, y0, yFondo, `H = ${H.toFixed(2).replace('.', ',')} m`);
  if (R && R.gob) cota(W - der + 54, yFondo, yPunta, `D = ${D.toFixed(2).replace('.', ',')} m`, '#9c3d2e');

  /* ---------- rótulos ---------- */
  /* Un solo rótulo, dentro del hueco: el resto del dibujo ya se explica solo
     y cualquier texto en el margen choca con la sobrecarga. */
  if (yFondo - y0 > 26)
    texto(svg, xMuro + anchoDer / 2, y0 + 20, 'EXCAVACIÓN',
          { tam: 11, color: '#9aa6b4', anc: 'middle', extra: { 'letter-spacing': '1.5' } });

  if (R && R.gob) {
    const nombre = esCarril ? R.mejorCarril.c.nom
                            : (R.gob.tab.perfil && R.gob.tab.perfil.nom);
    const sep = esCarril
      ? ' · cada ' + abajo(R.mejorCarril.s) + ' m' : '';
    texto(svg, xMuro - 12, yPunta + 20, (nombre || '—') + sep,
          { tam: 11.5, peso: 700, color: '#2b3642', anc: 'end' });
    texto(svg, xMuro - 12, yPunta + 35,
          (esCarril ? 'Longitud por carril ' : 'Longitud total ')
          + (H + D).toFixed(2).replace('.', ',') + ' m',
          { tam: 10.5, color: '#5d6a7a', anc: 'end' });
  }
}
