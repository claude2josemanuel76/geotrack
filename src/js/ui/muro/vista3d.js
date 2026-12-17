/* ============================================================
   HINCA Suite · Muros · Perspectiva con órbita libre
   ------------------------------------------------------------
   La sección del muro (zapata, alzado y diente) extruida a lo
   largo de un tramo del muro, con el terreno por estratos
   alrededor: el retenido, el de delante y el de cimentación. La
   cara de corte del principio del tramo enseña los estratos y la
   sección; el terreno se puede ver opaco, transparente u ocultar.

   Ejes: x atraviesa el muro (0 en la punta de la puntera, hacia
   el trasdós), y a lo largo del muro, z hacia arriba con la base
   de la zapata en z = 0, como en la sección.
   ============================================================ */
import { camaraOrbita, prismaSeccion, entreCotas, escenaSVG, OP_TERRENO, TRAZO_TERRENO } from '../escena3d.js';
import { tramaSuelo, tono, CAPAS } from '../formas.js';
import { alturaTerreno } from '../../core/calculo.js';
import { xIntrados } from '../../core/muro/modelo.js';
import { nfDe } from '../../core/agua.js';

const HORMIGON = '#b4bac3';
const AGUA = '#4f8fd0';
const f2 = x => x.toFixed(2).replace('.', ',');

/** El punto de vista de partida: por delante, a la izquierda y algo elevado. */
export const camaraMuroInicial = () => ({ az: 0.78, el: 0.36, zoom: 1, px: 0, py: 0 });

/** Contorno de la sección de hormigón, con el diente si lo hay. */
export function contornoMuro(G) {
  const d = G.diente;
  const pts = [[0, 0]];
  if (d) pts.push([d.x0, 0], [d.x0, -d.h], [d.x1, -d.h], [d.x1, 0]);
  pts.push([G.B, 0], [G.B, G.hz], [G.xB0, G.hz], [G.xB1, G.Htot], [G.xF1, G.Htot], [G.xF0, G.hz], [0, G.hz]);
  return pts.filter((p, i, A) => i === 0 || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-9);
}

/**
 * La perspectiva del muro.
 * @param {object} m        proyecto
 * @param {object} G        geometría resuelta
 * @param {object} cam      {az, el, zoom}
 * @param {string} terreno  'opaco', 'transparente' u 'oculto'
 */
export function muro3D(m, G, cam = camaraMuroInicial(), terreno = 'transparente') {
  const Htot = G.Htot, B = G.B;
  const Lw = +m.geom.L > 0 ? Math.min(+m.geom.L, Math.max(3 * Htot, 6)) : Math.max(2.5 * Htot, 6);
  const Xf = Math.max(1.5, 0.5 * Htot), Xr = B + Math.max(2.5, 0.9 * Htot);
  const Hs = Math.max(1.5, 0.45 * Htot) + (G.diente ? G.diente.h : 0);
  const a3 = (u, v, t) => [u, t, v], eje = [0, 1, 0];
  const tramos = 1;   // 3.20.0: de una pieza; el pintor común ordena bien sin trocear
  const caras = [];
  const extruir = (sec, o) => {
    for (let k = 0; k < tramos; k++) {
      prismaSeccion(sec, a3, Lw * k / tramos, Lw * (k + 1) / tramos, eje,
        { ...o, sinTapas: [k > 0, k < tramos - 1] }).forEach(c => caras.push(c));
    }
  };

  /* el hormigón */
  extruir(contornoMuro(G), { color: HORMIGON, tapa: '#c9ced5', trazo: 'rgba(40,50,60,.45)' });
  const lineas = [];

  /* el terreno, por estratos medidos desde la coronación */
  const estratos = m.estratos || [];
  const TR = estratos.map((s, i) => tramaSuelo(i, s.dr, 'm3d'));
  let defs = TR.map(t => t.def).join('');
  if (terreno !== 'oculto' && estratos.length) {
    const op = terreno === 'transparente' ? OP_TERRENO : 1, orden = 0;
    const sup = x => (x >= G.xB1 ? Htot + alturaTerreno(G.terreno, x - G.xB1) : G.yF);
    const muestras = (a, b) => {
      const n = Math.max(1, Math.ceil(Math.abs(b - a) / 0.25)), out = [];
      for (let k = 0; k <= n; k++) { const x = a + (b - a) * k / n; out.push([x, sup(x)]); }
      return out;
    };
    const bloques = [[[-Xf, -Hs], [0, -Hs], [0, G.yF], [-Xf, G.yF]]];
    if (G.yF > G.hz + 1e-6 && G.xF0 > 1e-6) bloques.push([[0, G.hz], [G.xF0, G.hz], [xIntrados(G, G.yF), G.yF], [0, G.yF]]);
    const dd = G.diente;
    if (dd) bloques.push([[0, -Hs], [dd.x0, -Hs], [dd.x0, 0], [0, 0]], [[dd.x0, -Hs], [dd.x1, -Hs], [dd.x1, -dd.h], [dd.x0, -dd.h]],
                         [[dd.x1, -Hs], [B, -Hs], [B, 0], [dd.x1, 0]]);
    else bloques.push([[0, -Hs], [B, -Hs], [B, 0], [0, 0]]);
    bloques.push([[B, -Hs], [Xr, -Hs], ...muestras(Xr, B)]);
    bloques.push([[G.xB0, G.hz], [B, G.hz], ...muestras(B, G.xB1)]);
    /* cotas de los contactos: la primera capa empieza en la superficie (y sigue por encima, si hay talud) */
    let z = Htot;
    estratos.forEach((s, i) => {
      const zTop = i === 0 ? Htot + 100 : z, zBot = i === estratos.length - 1 ? -Hs - 1 : z - (+s.e || 0);
      z -= +s.e || 0;
      bloques.forEach(b => {
        const P = entreCotas(b, zBot, zTop);
        if (P) extruir(P, { color: CAPAS[i % CAPAS.length], orden, op, tapa: `url(#${TR[i].id})`,
          trazo: terreno === 'transparente' ? TRAZO_TERRENO : 'rgba(90,102,114,.2)' });
      });
    });
    /* el agua: con el terreno transparente, una lámina a su nivel; opaco, su línea en la cara de corte */
    const nfT = Htot - (nfDe(m, 'nfT')), nfI = G.yF - (nfDe(m, 'nfI'));
    const lamina = (x0, x1, zz) => {
      if (!(zz > -Hs && zz < Htot + 1e-6) || !(x1 > x0)) return;
      if (terreno !== 'transparente') { lineas.push({ a: [x0, -0.01, zz], b: [x1, -0.01, zz], color: AGUA, ancho: 2, discontinua: true }); return; }
      const q = [[x0, 0, zz], [x1, 0, zz], [x1, Lw, zz], [x0, Lw, zz]];
      caras.push({ pts: q, nor: [0, 0, 1], fill: AGUA, op: 0.32, orden: 5, trazo: 'rgba(40,90,150,.6)' });
      caras.push({ pts: q.slice().reverse(), nor: [0, 0, -1], fill: AGUA, op: 0.32, orden: 5, trazo: 'rgba(40,90,150,.6)' });
    };
    if (isFinite(nfT)) lamina(nfT > G.hz ? G.xB0 + (G.xB1 - G.xB0) * (nfT - G.hz) / G.H : (nfT > 0 ? B : -Xf), Xr, nfT);
    if (isFinite(nfI)) lamina(-Xf, nfI > G.hz ? xIntrados(G, nfI) : (nfI > 0 ? 0 : Xr), nfI);
  }

  /* 3.20.0: cotas de verdad en la cara de corte que se vea (la del principio o la del final del
     tramo): la cadena puntera · talón y el ancho B bajo la zapata, el alzado H por delante y la
     coronación por encima. Antes eran textos sueltos y no se sabía qué medían. */
  const enCorte = (pa, pb, off) => [-0.02, Lw + 0.02].map(y => ({ a: [pa[0], y, pa[1]], b: [pb[0], y, pb[1]], off }));
  const dz = Math.max(0.35, 0.09 * Htot);
  const cotas = [
    { t: `B = ${f2(B)} m`, pos: enCorte([0, 0], [B, 0], [0, 0, -2 * dz]), prio: 3, minPx: 40 },
    { t: `H = ${f2(G.H)} m`, pos: enCorte([G.xF0, G.hz], [G.xF1, Htot], [-Math.max(0.5, 0.12 * Htot), 0, 0]), prio: 3 },
    { t: `${f2(G.tc)} m`, pos: enCorte([G.xF1, Htot], [G.xB1, Htot], [0, 0, dz]), minPx: 12 },
  ];
  if (G.Lp > 0) cotas.push({ t: `puntera ${f2(G.Lp)}`, pos: enCorte([0, 0], [G.Lp, 0], [0, 0, -dz]), tam: 9.5, minPx: 18 });
  if (G.Lt > 0) cotas.push({ t: `talón ${f2(G.Lt)}`, pos: enCorte([G.xB0, 0], [B, 0], [0, 0, -dz]), tam: 9.5, minPx: 24 });
  const rotulos = [];
  if (G.diente) rotulos.push({ p: [(G.diente.x0 + G.diente.x1) / 2, -0.02, -G.diente.h - 0.25], t: `diente ${f2(G.diente.b)} × ${f2(G.diente.h)}`, tam: 10 });
  /* la sobrecarga: flechas sobre el trasdós, como en la pantalla */
  const q = +(m.cargas || {}).q || 0, flechas = [];
  if (q > 0) {
    const zs = x => Htot + alturaTerreno(G.terreno, x - G.xB1), alto = Math.max(0.6, 0.18 * Htot), nq = 5;
    for (let k = 0; k < nq; k++) {
      const x = G.xB1 + 0.3 + (Xr - G.xB1 - 0.6) * (k + 0.5) / nq;
      flechas.push({ a: [x, Lw / 2, zs(x) + alto], b: [x, Lw / 2, zs(x) + 0.02], color: '#8a4b12' });
    }
    const xm = G.xB1 + 0.3 + (Xr - G.xB1 - 0.6) * 0.5 / nq;
    rotulos.push({ p: [xm, Lw / 2, zs(xm) + alto + 0.1], t: `q = ${f2(q)} kPa`, color: '#8a4b12', siempre: true });
  }

  const C = camaraOrbita([B / 2, Lw / 2, Htot / 2 - Hs / 4], 3.0 * Math.max(Xr + Xf, Lw, Htot + Hs), cam.az, cam.el);
  return escenaSVG(caras, C, { zoom: cam.zoom, px: cam.px, py: cam.py, defs, rotulos, lineas, cotas, flechas, pie: cam.informe ? '' : undefined,
    ejes: [{ v: [1, 0, 0], t: 'trasdós', color: '#8a4b12' }, { v: [0, 0, 1], t: 'z', color: '#4a5c70' }],
    titulo: `Muro en perspectiva · tramo de ${f2(Lw)} m` + (terreno === 'oculto' ? '' : ' con el terreno') });
}
