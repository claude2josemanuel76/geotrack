/* ============================================================
   HINCA Suite · Forma del terreno del trasdós
   ------------------------------------------------------------
   Los cuatro casos del croquis, comunes a los módulos que
   retienen terreno: horizontal, talud indefinido, talud y meseta,
   y berma con talud y meseta. El lado de delante es horizontal.
   ============================================================ */
import { campo, rejilla, subtitulo, marcarSucio, alCambiar, pintarPaso } from './comun.js';

const FORMAS = [
  ['horizontal', 'Horizontal', 'M6 22 H52'],
  ['talud', 'Talud', 'M6 6 L52 22'],
  ['talud-meseta', 'Talud y meseta', 'M6 8 H26 L52 22'],
  ['berma-talud', 'Berma, talud y meseta', 'M6 8 H20 L36 22 H52'],
];

/**
 * Pinta las cuatro tarjetas y los campos de la forma elegida.
 * @param {HTMLElement} c
 * @param {object} geom   objeto que guarda la forma en geom.terreno
 * @param {{titulo?: string, notaTalud?: string, notaBandas?: string, elemento?: string}} o
 */
export function selectorFormaTerreno(c, geom, o = {}) {
  subtitulo(c, o.titulo || 'Terreno del trasdós');
  const T = geom.terreno = { forma: 'horizontal', beta: 20, ht: 2, b: 1, ...(geom.terreno || {}) };
  const fila = document.createElement('div');
  fila.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:2px 0 10px';
  FORMAS.forEach(([id, nom, d]) => {
    const b = document.createElement('button');
    b.type = 'button';
    const sel = T.forma === id;
    b.title = nom;
    b.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 8px;'
      + 'background:' + (sel ? 'var(--azul-claro)' : 'var(--panel)') + ';cursor:pointer;border-radius:3px;'
      + 'border:1px solid ' + (sel ? 'var(--azul)' : 'var(--borde)') + ';min-width:104px';
    /* el croquis: terreno a la izquierda, el elemento a la derecha y el lado
       de delante más abajo, como en los planos */
    const el = o.elemento === 'muro'
      ? `<path d="M52 22 h4 v14 h6 v4 h-16 v-4 h6 z" fill="${sel ? 'var(--azul)' : '#5d6a7a'}"/>`
      : `<rect x="54" y="20" width="4" height="24" fill="${sel ? 'var(--azul)' : '#5d6a7a'}"/>`;
    b.innerHTML = `<svg width="88" height="46" viewBox="0 0 88 46" aria-hidden="true">
      <path d="${d} H56 V40 H6 Z" fill="#e9dcc4" stroke="none"/>
      <path d="${d}" fill="none" stroke="#8a6a3a" stroke-width="1.6"/>
      ${el}
      <path d="M58 34 H84" stroke="#8a6a3a" stroke-width="1.6"/>
      <path d="M58 34 H84 V40 H58 Z" fill="#e9dcc4"/></svg>
      <span class="nombre-forma">${nom}</span>`;
    b.onclick = () => { T.forma = id; marcarSucio(); pintarPaso(); alCambiar(); };
    fila.appendChild(b);
  });
  c.appendChild(fila);
  if (T.forma !== 'horizontal') {
    const r2 = rejilla(c);
    campo(r2, 'Ángulo del talud β (°)', T, 'beta', { tipo: 'number', paso: '1' });
    if (T.forma !== 'talud') campo(r2, 'Altura del talud (m)', T, 'ht', { tipo: 'number', paso: '0.1' });
    if (T.forma === 'berma-talud') campo(r2, 'Ancho de la berma (m)', T, 'b', { tipo: 'number', paso: '0.1' });
    const p = document.createElement('p');
    p.className = 'nota';
    p.style.cssText = 'font-size:11.5px;color:var(--texto-tenue);margin:6px 0 0';
    p.textContent = T.forma === 'talud'
      ? (o.notaTalud || 'Talud indefinido: empuje de Coulomb con el ángulo β del terreno.')
      : (o.notaBandas || 'El terreno por encima de la coronación se reparte como bandas de sobrecarga '
        + '(método de GEO5, ČSN 73 0037) y pesa en la estabilidad global.');
    c.appendChild(p);
  }
  return T;
}
