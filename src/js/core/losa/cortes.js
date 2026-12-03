/* ============================================================
   HINCA Suite · Losas · Cortes por un eje
   ------------------------------------------------------------
   Asiento, presión sobre el terreno y momentos a lo largo de una
   línea de la planta: y = cte (corte en x) o x = cte (corte en y).
   El asiento y la presión, con las cargas de servicio; los
   momentos, los de cálculo.
   ============================================================ */
import { cajaLosa, dentroDeLosa } from './malla.js';
import { localizar, esfuerzosEn } from './placa.js';
import { plantaDe } from './planta.js';

/**
 * @param {object} R    resultado de calcularLosa
 * @param {'x'|'y'} dir dirección en que avanza el corte
 * @param {number} pos  la otra coordenada (m)
 * @returns {{dir, pos, s: number[], w: number[], p: number[], m: number[], mp: number[]}}
 *          s abscisa a lo largo del corte; w en mm; p en kPa; m el momento en la
 *          dirección del corte y mp el perpendicular (kN·m/m); null fuera de la losa
 */
export function corte(R, dir, pos, n = 241) {
  const g = R.geom || plantaDe(R.modelo.geom), caja = cajaLosa(g);
  const a = dir === 'x' ? caja.x0 : caja.y0, b = dir === 'x' ? caja.x1 : caja.y1;
  const out = { dir, pos, s: [], w: [], p: [], m: [], mp: [] };
  for (let k = 0; k < n; k++) {
    const s = a + (b - a) * k / (n - 1);
    const x = dir === 'x' ? s : pos, y = dir === 'x' ? pos : s;
    out.s.push(s);
    const r = dentroDeLosa(g, x, y) ? localizar(R.malla, x, y) : null;
    if (!r) { out.w.push(null); out.p.push(null); out.m.push(null); out.mp.push(null); continue; }
    const car = esfuerzosEn(R.malla, R.C.CAR.sol, r.ie, r.xi, r.eta);
    const elu = esfuerzosEn(R.malla, R.C.ELU.sol, r.ie, r.xi, r.eta);
    out.w.push(car.w * 1000);
    out.p.push(car.w > 0 ? car.p : 0);
    out.m.push(dir === 'x' ? elu.mx : elu.my);
    out.mp.push(dir === 'x' ? elu.my : elu.mx);
  }
  return out;
}

/** Los cortes que tiene sentido ofrecer: por los ejes de pilares y por el centro. */
export function cortesPropuestos(m) {
  const caja = cajaLosa(plantaDe(m.geom));
  const r2 = v => Math.round(v * 100) / 100;
  const xs = [...new Set((m.cargas.pilares || []).map(p => r2(+p.x)))].sort((p, q) => p - q);
  const ys = [...new Set((m.cargas.pilares || []).map(p => r2(+p.y)))].sort((p, q) => p - q);
  const cx = r2((caja.x0 + caja.x1) / 2), cy = r2((caja.y0 + caja.y1) / 2);
  const L = [
    ...ys.map(y => ({ dir: 'x', pos: y, nombre: `y = ${String(y).replace('.', ',')}` })),
    ...xs.map(x => ({ dir: 'y', pos: x, nombre: `x = ${String(x).replace('.', ',')}` })),
  ];
  if (!ys.includes(cy)) L.push({ dir: 'x', pos: cy, nombre: `y = ${String(cy).replace('.', ',')} (centro)` });
  if (!xs.includes(cx)) L.push({ dir: 'y', pos: cx, nombre: `x = ${String(cx).replace('.', ',')} (centro)` });
  return L;
}
