/* ============================================================
   GeoTrack Bulbo · Dibujo de un ábaco de la Guía (figuras 3.2
   a 3.5) con el punto de lectura del tramo.
   Devuelve el SVG como texto; solo lleva números y rótulos fijos.
   ============================================================ */
import { ABACOS } from './core/bulbo.js';

const PASOS = {
  arenas:       { x: 1,   y: 0.1, alt: 20, altMax: 100, rechazo: true },
  arcillas:     { x: 0.5, y: 0.1, alt: 0.1 },
  margas:       { x: 1,   y: 0.1, alt: 1 },
  rocaAlterada: { x: 1,   y: 0.2, alt: 1 },
};
const ESTILO = { IRS: '', IR: '10 4 2 4', IU: '7 4' };
const coma = (v, d) => v.toFixed(d).replace('.', ',');
const dec = p => (p < 1 ? (String(p).split('.')[1] || '').length : 0);

/**
 * @param {string} terreno  clave de ABACOS
 * @param {string} iny      curva activa
 * @param {{pl:number, aLim:number}|null} punto
 */
export function svgAbaco(terreno, iny, punto) {
  const A = ABACOS[terreno], P = PASOS[terreno];
  const W = 640, H = 360, ml = 58, mr = 70, mt = 34, mb = 70;
  const xMax = A.plMax;
  const top = Math.max(...Object.values(A.curvas).map(c => c[c.length - 1][1]));
  const yMax = Math.ceil((top + P.y * 0.6) / P.y) * P.y;
  const X = x => ml + (x / xMax) * (W - ml - mr);
  const Y = y => H - mb - (y / yMax) * (H - mt - mb);
  const s = [];
  s.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, sans-serif" font-size="11">`);
  s.push(`<rect x="0" y="0" width="${W}" height="${H}" fill="#fdf8f0"/>`);
  /* rejilla y eje Y */
  for (let y = 0; y <= yMax + 1e-9; y += P.y) {
    s.push(`<line x1="${X(0)}" x2="${X(xMax)}" y1="${Y(y)}" y2="${Y(y)}" stroke="#e8e0d2"/>`);
    s.push(`<text x="${ml - 6}" y="${Y(y) + 4}" text-anchor="end">${coma(y, 1)}</text>`);
  }
  s.push(`<text x="${ml - 40}" y="14" font-weight="600">a<tspan font-size="8" dy="2">lim</tspan><tspan dy="-2"> (MPa)</tspan></text>`);
  /* eje X principal: p_l */
  for (let x = 0; x <= xMax + 1e-9; x += P.x) {
    s.push(`<line x1="${X(x)}" x2="${X(x)}" y1="${Y(0)}" y2="${Y(0) + 4}" stroke="#333"/>`);
    s.push(`<text x="${X(x)}" y="${Y(0) + 16}" text-anchor="middle">${coma(x, dec(P.x))}</text>`);
  }
  s.push(`<text x="${X(xMax) + 10}" y="${Y(0) + 16}">p<tspan font-size="8" dy="2">l</tspan><tspan dy="-2"> (MPa)</tspan></text>`);
  /* segunda escala */
  const y2 = Y(0) + 40, xAltMax = Math.min(xMax / A.alt.k, P.altMax ?? Infinity);
  s.push(`<line x1="${X(0)}" x2="${X(xMax)}" y1="${y2}" y2="${y2}" stroke="#333"/>`);
  for (let v = 0; v <= xAltMax + 1e-9; v += P.alt) {
    s.push(`<line x1="${X(v * A.alt.k)}" x2="${X(v * A.alt.k)}" y1="${y2}" y2="${y2 - 4}" stroke="#333"/>`);
    s.push(`<text x="${X(v * A.alt.k)}" y="${y2 + 14}" text-anchor="middle">${coma(v, dec(P.alt))}</text>`);
  }
  if (P.rechazo) s.push(`<line x1="${X(xAltMax * A.alt.k)}" x2="${X(xMax)}" y1="${y2}" y2="${y2}" stroke="#fdf8f0" stroke-width="3"/>`
    + `<line x1="${X(xAltMax * A.alt.k)}" x2="${X(xMax)}" y1="${y2}" y2="${y2}" stroke="#333" stroke-dasharray="8 5"/>`
    + `<text x="${(X(xAltMax * A.alt.k) + X(xMax)) / 2}" y="${y2 - 5}" text-anchor="middle">rechazo</text>`);
  s.push(`<text x="${X(xMax) + 10}" y="${y2 + 4}">${A.alt.v === 'N' ? 'N (SPT)' : 'q<tspan font-size="8" dy="2">u</tspan><tspan dy="-2"> (MPa)</tspan>'}</text>`);
  s.push(`<line x1="${X(0)}" x2="${X(0)}" y1="${Y(0)}" y2="${Y(yMax)}" stroke="#333"/>`);
  s.push(`<line x1="${X(0)}" x2="${X(xMax)}" y1="${Y(0)}" y2="${Y(0)}" stroke="#333"/>`);
  /* curvas */
  for (const [k, c] of Object.entries(A.curvas)) {
    const act = k === iny;
    const d = c.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('');
    s.push(`<path d="${d}" fill="none" stroke="${act ? '#2f5f96' : '#9aa3ad'}" stroke-width="${act ? 2.6 : 1.6}"${ESTILO[k] ? ` stroke-dasharray="${ESTILO[k]}"` : ''}/>`);
    const [xu, yu] = c[c.length - 1];
    s.push(`<text x="${X(xu) + 6}" y="${Y(yu) + 4}" font-weight="${act ? 700 : 400}" fill="${act ? '#244a75' : '#6b7480'}">${k}</text>`);
  }
  /* punto de lectura */
  if (punto && isFinite(punto.pl) && punto.aLim !== null && isFinite(punto.aLim)) {
    const px = X(Math.min(punto.pl, xMax)), py = Y(punto.aLim);
    s.push(`<line x1="${px}" x2="${px}" y1="${Y(0)}" y2="${py}" stroke="#b3261e" stroke-dasharray="3 3"/>`);
    s.push(`<line x1="${X(0)}" x2="${px}" y1="${py}" y2="${py}" stroke="#b3261e" stroke-dasharray="3 3"/>`);
    s.push(`<circle cx="${px}" cy="${py}" r="4.5" fill="#b3261e"/>`);
    const izq = px > X(xMax * 0.7);
    s.push(`<text x="${px + (izq ? -8 : 8)}" y="${py - 8}" text-anchor="${izq ? 'end' : 'start'}" fill="#b3261e" font-weight="600" stroke="#fdf8f0" stroke-width="4" paint-order="stroke">a<tspan font-size="8" dy="2">lim</tspan><tspan dy="-2"> = </tspan>${coma(punto.aLim, 3)} MPa</text>`);
  }
  s.push('</svg>');
  return s.join('');
}
