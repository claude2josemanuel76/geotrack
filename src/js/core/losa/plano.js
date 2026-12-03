/* ============================================================
   HINCA Suite · Losas · Plano de armado
   ------------------------------------------------------------
   De la armadura necesaria en cada nodo salen las zonas de
   refuerzo de cada capa. En cada fila de elementos paralela a las
   barras se buscan los tramos seguidos donde la malla base no
   basta; los tramos de filas vecinas que empiezan y acaban casi a
   la vez se juntan en una zona de barras iguales, y cada zona se
   alarga en la dirección de las barras lo que pide su anclaje
   (UNE-EN 1992-1-1, 8.4.3), sin salirse de la losa. Cada zona
   lleva sus barras contadas y su longitud, que es lo que se lleva
   a obra y lo que se mide.
   ============================================================ */
import { anclajeBasico, areaBarra } from '../muro/materiales.js';
import { cajaLosa } from './malla.js';

const redondeo = (v, p = 0.05) => Math.ceil(v / p - 1e-9) * p;

/**
 * @param {object} malla  la de la losa
 * @param {object} arm    resultado de armarLosa: {base, capas: [{id, nom, dir, cara, req, base, refuerzo}]}
 * @param {object} mat    {H, A, recInf, recSup}
 * @param {object} geom   la geometría, para no salirse de la caja de la losa
 * @returns {{zonas: object[], kg: number}}
 */
export function planoArmado(malla, arm, mat, geom) {
  const caja = cajaLosa(geom);
  const zonas = [];
  let n = 0;
  for (const capa of arm.capas) {
    if (!capa.refuerzo) continue;
    const AsBase = (capa.base || arm.base).As;
    const nec = capa.req.map(v => v > AsBase + 1e-6);
    const marcado = malla.elementos.map(e => e.n.some(nd => nec[nd]));
    const r = capa.refuerzo, phi = r.phi, sm = r.s / 100;
    const lb = anclajeBasico(phi, mat.H, mat.A, capa.cara === 'inf') / 1000;
    const rec = (capa.cara === 'inf' ? mat.recInf : mat.recSup) / 1000;
    const enX = capa.dir === 'x';
    /* tramos seguidos de cada fila paralela a las barras: a lo largo (l0, l1) y a lo ancho (t0, t1) */
    const filas = new Map();
    malla.elementos.forEach((e, ie) => {
      if (!marcado[ie]) return;
      const f = enX ? e.j : e.i;
      if (!filas.has(f)) filas.set(f, []);
      filas.get(f).push(e);
    });
    const tramos = [];
    [...filas.keys()].sort((p, q) => p - q).forEach(f => {
      const es = filas.get(f).sort((p, q) => (enX ? p.i - q.i : p.j - q.j));
      let t = null;
      for (const e of es) {
        const k = enX ? e.i : e.j, l0 = enX ? e.x0 : e.y0, l1 = enX ? e.x0 + e.a : e.y0 + e.b;
        if (t && k === t.k + 1) { t.l1 = l1; t.k = k; }
        else { t = { f, k, l0, l1, t0: enX ? e.y0 : e.x0, t1: enX ? e.y0 + e.b : e.x0 + e.a }; tramos.push(t); }
      }
    });
    /* tramos de filas vecinas que empiezan y acaban casi a la vez, a la misma zona:
       así cada zona es de barras de una misma longitud */
    const abiertas = [], grupos = [];
    for (const t of tramos) {
      let mejor = null, solapeMax = 0;
      for (const z of abiertas) {
        if (z.f !== t.f - 1) continue;
        const s = Math.min(z.l1, t.l1) - Math.max(z.l0, t.l0);
        const tol = Math.max(0.75, 0.15 * Math.max(z.l1 - z.l0, t.l1 - t.l0));
        if (s > 0 && Math.abs(z.l0 - t.l0) <= tol && Math.abs(z.l1 - t.l1) <= tol && s > solapeMax) { solapeMax = s; mejor = z; }
      }
      if (mejor) {
        mejor.l0 = Math.min(mejor.l0, t.l0); mejor.l1 = Math.max(mejor.l1, t.l1); mejor.t1 = t.t1; mejor.f = t.f;
      } else {
        const z = { ...t };
        abiertas.push(z); grupos.push(z);
      }
      /* las zonas que ya no pueden seguir creciendo se cierran */
      for (let k = abiertas.length - 1; k >= 0; k--) if (abiertas[k].f < t.f - 1) abiertas.splice(k, 1);
    }
    for (const z of grupos) {
      /* alargada con el anclaje en la dirección de las barras */
      const a0 = enX ? caja.x0 : caja.y0, a1 = enX ? caja.x1 : caja.y1;
      const l0 = Math.max(z.l0 - lb, a0 + rec), l1 = Math.min(z.l1 + lb, a1 - rec);
      const L = redondeo(l1 - l0);
      const barras = Math.floor((z.t1 - z.t0) / sm + 1e-9) + 1;
      const kg = barras * L * areaBarra(phi) * 1e-6 * 7850;
      n++;
      zonas.push({ id: 'R' + n, capa: capa.id, nom: capa.nom, cara: capa.cara, dir: capa.dir,
                   x0: enX ? l0 : z.t0, x1: enX ? l1 : z.t1, y0: enX ? z.t0 : l0, y1: enX ? z.t1 : l1,
                   phi, s: r.s, barras, L, lb, kg });
    }
  }
  return { zonas, kg: zonas.reduce((t, z) => t + z.kg, 0) };
}
