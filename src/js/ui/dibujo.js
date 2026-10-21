/* ============================================================
   HINCA Suite · Dibujo de la sección transversal
   ------------------------------------------------------------
   Se redibuja en cada cambio: es la comprobación visual de que
   lo tecleado es lo que se quiere calcular.
   ============================================================ */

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

  const y0 = arr;                                  // coronación del terreno retenido
  const alto = A - arr - aba;
  const yz = z => y0 + (z / zMax) * alto;          // profundidad (m) → pixel

  const yFondo = yz(H);
  const yPunta = yz(H + D);

  /* ---------- estratos ---------- */
  let z = 0, iG = 0, iC = 0;
  const capas = [];
  (m.estratos || []).forEach(s => {
    const e = Math.max(+s.e || 0, 0);
    if (e <= 0) return;
    const z1 = z, z2 = Math.min(z + e, zMax);
    const color = s.dr === 'coh' ? COLOR_COH[iC++ % COLOR_COH.length]
                                 : COLOR_GRAN[iG++ % COLOR_GRAN.length];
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
  nivelAgua(+m.agua.nfT, izq, xMuro, 'izq');
  if (+m.agua.nfI >= 0) nivelAgua(H + +m.agua.nfI, xMuro, W - der, 'der');

  /* ---------- sobrecarga ---------- */
  const q = +m.cargas.q || 0;
  if (q > 0) {
    const g = el('g', {}, svg);
    for (let x = izq + 10; x < xMuro - 8; x += 26) {
      el('line', { x1: x, y1: y0 - 20, x2: x, y2: y0 - 3, stroke: '#4a5c70', 'stroke-width': 1.1 }, g);
      el('path', { d: `M${x - 3} ${y0 - 8} L${x} ${y0 - 2} L${x + 3} ${y0 - 8} z`, fill: '#4a5c70' }, g);
    }
    el('line', { x1: izq, y1: y0 - 20, x2: xMuro - 8, y2: y0 - 20,
                 stroke: '#4a5c70', 'stroke-width': 1.1 }, g);
    texto(g, izq, y0 - 26, `q = ${q} kPa`, { tam: 11, peso: 600, color: '#3b4a5c' });
  }

  /* ---------- pantalla ---------- */
  el('rect', { x: xMuro - 5, y: y0, width: 10, height: yPunta - y0,
               fill: esCarril ? '#8a6a3c' : '#4a5a6a', stroke: '#2b3642', 'stroke-width': 1 }, svg);
  /* la parte hincada, más clara */
  el('rect', { x: xMuro - 5, y: yFondo, width: 10, height: yPunta - yFondo,
               fill: '#ffffff', 'fill-opacity': .22 }, svg);

  /* ---------- apoyos ---------- */
  (m.geom.apoyos || []).forEach((a, i) => {
    const za = +a.z;
    if (!(za >= 0) || za > zMax) return;
    const y = yz(za);
    const g = el('g', {}, svg);
    if (a.tipo === 'anclaje') {
      el('line', { x1: xMuro, y1: y, x2: xMuro - 92, y2: y + 46,
                   stroke: '#9c3d2e', 'stroke-width': 2 }, g);
      el('rect', { x: xMuro - 104, y: y + 40, width: 16, height: 14,
                   fill: '#9c3d2e', transform: `rotate(26 ${xMuro - 96} ${y + 47})` }, g);
    } else {
      el('line', { x1: xMuro + 2, y1: y, x2: W - der, y2: y, stroke: '#1f6f4a', 'stroke-width': 3 }, g);
      el('path', { d: `M${xMuro + 12} ${y - 6} l0 12 l-10 -6 z`, fill: '#1f6f4a' }, g);
    }
    const Rk = R && R.apoyosProyecto && R.apoyosProyecto[i] ? R.apoyosProyecto[i].R : null;
    texto(g, xMuro + 18, y - 6,
      `${a.etiqueta || ((a.tipo === 'anclaje' ? 'Tirante' : 'Codal') + ' ' + (i + 1))}`
      + ` · z ${za} m`
      + (Rk !== null ? ` · R ${Rk.toFixed(1)} kN/m` : ''),
      { tam: 10.5, color: a.tipo === 'anclaje' ? '#9c3d2e' : '#1f6f4a', peso: 600 });
  });

  /* ---------- líneas de terreno ---------- */
  el('line', { x1: izq, y1: y0, x2: xMuro, y2: y0, stroke: '#6b5f49', 'stroke-width': 1.6 }, svg);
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
      ? ' · cada ' + R.mejorCarril.s.toFixed(2).replace('.', ',') + ' m' : '';
    texto(svg, xMuro - 12, yPunta + 20, (nombre || '—') + sep,
          { tam: 11.5, peso: 700, color: '#2b3642', anc: 'end' });
    texto(svg, xMuro - 12, yPunta + 35,
          (esCarril ? 'Longitud por carril ' : 'Longitud total ')
          + (H + D).toFixed(2).replace('.', ',') + ' m',
          { tam: 10.5, color: '#5d6a7a', anc: 'end' });
  }
}
