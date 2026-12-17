/* ============================================================
   HINCA Suite · Zapatas · Perspectiva con órbita libre
   ------------------------------------------------------------
   La zapata con el arranque del pilar (o del muro, si es
   corrida), a su profundidad, en un bloque de terreno por
   estratos. El terreno se puede ver transparente (lo normal: se
   ve la zapata enterrada), opaco con el cuarto que da a la cámara
   retirado, o quitarlo.

   Ejes: x a lo largo de B, y a lo largo de L, z hacia arriba con
   la superficie del terreno en z = 0.
   ============================================================ */
import { camaraOrbita, caja, entreCotas, prismaSeccion, escenaSVG, OP_TERRENO, TRAZO_TERRENO, EJES_PLANTA } from '../escena3d.js';
import { tramaSuelo, CAPAS } from '../formas.js';
import { geometriaZapata } from '../../core/zapata/calculo.js';
import { nfDe } from '../../core/agua.js';

const HORMIGON = '#b4bac3', PILAR = '#9aa3ad', AGUA = '#4f8fd0';
const f2 = x => x.toFixed(2).replace('.', ',');

export const camaraZapataInicial = () => ({ az: 0.70, el: 0.42, zoom: 1, px: 0, py: 0 });

/**
 * La perspectiva de la zapata.
 * @param {object} m        proyecto
 * @param {object} R        resultado (con su geometría) o null
 * @param {object} cam      {az, el, zoom}
 * @param {string} terreno  'transparente', 'opaco' u 'oculto'
 */
export function zapata3D(m, R, cam = camaraZapataInicial(), terreno = 'transparente') {
  const d = geometriaZapata(R && R.geom ? R.geom : m.geom);
  if (!(d.B > 0) || !(d.h > 0) || !(d.D > 0)) return null;
  const { B, h, D, cx } = d;
  const L = d.corrida ? Math.max(4, 3 * B) : d.L, cy = d.corrida ? L : d.cy;
  const Hc = Math.max(0.8, 0.45 * Math.max(B, L > 6 ? B : L));
  const X = Math.max(B / 2 + 1.5, 1.1 * B), Y = d.corrida ? L / 2 : Math.max(L / 2 + 1.5, 1.1 * L);
  const Hs = Math.max(1.5, 1.2 * B);
  const caras = [];
  const mete = cs => cs.forEach(c => caras.push(c));

  /* la zapata y el arranque del pilar o del muro */
  mete(caja(-B / 2, -L / 2, -D, B / 2, L / 2, -D + h, { color: HORMIGON, trazo: 'rgba(40,50,60,.5)' }));
  mete(caja(-cx / 2, -cy / 2, -D + h, cx / 2, cy / 2, Hc, { color: PILAR, trazo: 'rgba(40,50,60,.5)' }));

  /* el terreno por estratos, desde la superficie */
  const estratos = m.estratos || [];
  const TR = estratos.map((s, i) => tramaSuelo(i, s.dr, 'z3d'));
  const defs = TR.map(t => t.def).join('');
  const C = camaraOrbita([0, 0, -D / 2], 3.0 * Math.max(2 * X, 2 * Y, D + Hs + Hc), cam.az, cam.el);
  if (terreno !== 'oculto' && estratos.length) {
    const opaco = terreno === 'opaco', op = opaco ? 1 : OP_TERRENO, orden = 0;
    /* opaco: se retira el cuarto que da a la cámara, para ver la zapata */
    const sx = C.o.x < 0 ? -1 : 1, sy = C.o.y < 0 ? -1 : 1;
    const plantas = opaco
      ? [[-sx * X, 0, -Y, Y], [0, sx * X, -sy * Y, 0]].map(([a, b, c2, d2]) => [Math.min(a, b), Math.max(a, b), Math.min(c2, d2), Math.max(c2, d2)])
      : [[-X, X, -Y, Y]];
    let z = 0;
    estratos.forEach((s, i) => {
      const zTop = z, zBot = i === estratos.length - 1 ? -D - Hs : z - (+s.e || 0);
      z -= +s.e || 0;
      if (zTop <= -D - Hs) return;
      const z0 = Math.max(zBot, -D - Hs);
      plantas.forEach(([x0, x1, y0, y1]) => {
        /* cada bloque, por su sección en x-z extruida en y: así se trocea igual que el resto */
        const P = entreCotas([[x0, -D - Hs], [x1, -D - Hs], [x1, 0], [x0, 0]], z0, zTop);
        if (!P) return;
        mete(prismaSeccion(P, (u, v, t) => [u, t, v], y0, y1, [0, 1, 0],
          { color: CAPAS[i % CAPAS.length], orden, op, tapa: `url(#${TR[i].id})`, trazo: opaco ? 'rgba(90,102,114,.2)' : TRAZO_TERRENO }));
      });
    });
    const zw = -(nfDe(m));
    if (!opaco && zw < 0 && zw > -D - Hs) {
      const q = [[-X, -Y, zw], [X, -Y, zw], [X, Y, zw], [-X, Y, zw]];
      caras.push({ pts: q, nor: [0, 0, 1], fill: AGUA, op: 0.30, orden: 5, trazo: 'rgba(40,90,150,.6)' });
      caras.push({ pts: q.slice().reverse(), nor: [0, 0, -1], fill: AGUA, op: 0.30, orden: 5, trazo: 'rgba(40,90,150,.6)' });
    }
  }

  /* 3.20.0: cotas de verdad, en el primer borde que se vea entero; h y D en la esquina que se
     vea. Con el terreno opaco solo salen las que deja ver el cuarto retirado. */
  const sep = Math.max(0.35, 0.18 * B), esquinas = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const cotas = [
    { t: `B = ${f2(B)} m`, prio: 3, pos: [-1, 1].flatMap(sy => [
      { a: [-B / 2, sy * L / 2, -D], b: [B / 2, sy * L / 2, -D], off: [0, sy * sep, 0] }]) },
    { t: `h = ${f2(h)} m`, minPx: 12, pos: esquinas.map(([sx, sy]) => ({ a: [sx * B / 2, sy * L / 2, -D], b: [sx * B / 2, sy * L / 2, -D + h], off: [sx * sep * 0.7, sy * sep * 0.7, 0] })) },
    { t: `D = ${f2(D)} m`, prio: 2, pos: esquinas.map(([sx, sy]) => ({ a: [sx * B / 2, sy * L / 2, -D], b: [sx * B / 2, sy * L / 2, 0], off: [sx * sep * 1.6, sy * sep * 1.6, 0] })) },
  ];
  if (!d.corrida) cotas.push({ t: `L = ${f2(L)} m`, prio: 3, pos: [-1, 1].flatMap(sx => [
    { a: [sx * B / 2, -L / 2, -D], b: [sx * B / 2, L / 2, -D], off: [sx * sep, 0, 0] }]) });
  const N = R && R.V && R.V.peor ? R.V.peor.r.N : null;
  const rotulos = [], flechas = [];
  if (N > 0) {
    flechas.push({ a: [0, 0, Hc + 0.9], b: [0, 0, Hc + 0.02], color: '#8a4b12' });
    rotulos.push({ p: [0, 0, Hc + 1.0], t: `N = ${Math.round(N)} kN`, color: '#8a4b12', siempre: true });
  }
  return escenaSVG(caras, C, { zoom: cam.zoom, px: cam.px, py: cam.py, defs, rotulos, cotas, flechas, ejes: EJES_PLANTA, pie: cam.informe ? '' : undefined,
    titulo: `Zapata ${d.corrida ? 'corrida' : 'aislada'} en perspectiva` + (terreno === 'oculto' ? '' : ' con el terreno') });
}
