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
import { camaraOrbita, prismaSeccion, entreCotas, escenaSVG } from '../escena3d.js';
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
  const tramos = Math.max(4, Math.round(Lw / 0.9));
  const caras = [];
  const extruir = (sec, o) => {
    for (let k = 0; k < tramos; k++) {
      prismaSeccion(sec, a3, Lw * k / tramos, Lw * (k + 1) / tramos, eje,
        { ...o, sinTapas: [k > 0, k < tramos - 1] }).forEach(c => caras.push(c));
    }
  };

  /* el hormigón */
  extruir(contornoMuro(G), { color: HORMIGON, orden: 5, tapa: '#c9ced5', trazo: 'rgba(40,50,60,.30)', trozo: 0.8 });
  const lineas = [];

  /* el terreno, por estratos medidos desde la coronación */
  const estratos = m.estratos || [];
  const TR = estratos.map((s, i) => tramaSuelo(i, s.dr, 'm3d'));
  let defs = TR.map(t => t.def).join('');
  if (terreno !== 'oculto' && estratos.length) {
    const op = terreno === 'transparente' ? 0.22 : 1, orden = terreno === 'transparente' ? 8 : 5;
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
          trazo: terreno === 'transparente' ? 'rgba(90,102,114,.08)' : 'rgba(90,102,114,.2)', trozo: 0.9 });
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

  /* rótulos: dimensiones en la cara de corte y la sobrecarga sobre el trasdós */
  const rotulos = [
    { p: [B / 2, -0.02, -0.35], t: `B = ${f2(B)} m` },
    { p: [Math.min(G.xF0, G.xF1) - 0.15, -0.02, G.hz + G.H / 2], t: `H = ${f2(G.H)} m`, anc: 'end' },
    { p: [(G.xF1 + G.xB1) / 2, -0.02, Htot + 0.25], t: `${f2(G.tc)} m` },
  ];
  if (G.Lp > 0) rotulos.push({ p: [G.Lp / 2, -0.02, G.hz + 0.25], t: `puntera ${f2(G.Lp)}`, tam: 10 });
  if (G.Lt > 0) rotulos.push({ p: [G.xB0 + G.Lt / 2, -0.02, G.hz + 0.25], t: `talón ${f2(G.Lt)}`, tam: 10 });
  if (G.diente) rotulos.push({ p: [(G.diente.x0 + G.diente.x1) / 2, -0.02, -G.diente.h - 0.25], t: `diente ${f2(G.diente.b)} × ${f2(G.diente.h)}`, tam: 10 });
  const q = +(m.cargas || {}).q || 0;
  if (q > 0) rotulos.push({ p: [(B + Xr) / 2, Lw / 2, Htot + alturaTerreno(G.terreno, (B + Xr) / 2 - G.xB1) + 0.35], t: `q = ${f2(q)} kPa`, color: '#8a4b12' });

  const C = camaraOrbita([B / 2, Lw / 2, Htot / 2 - Hs / 4], 3.0 * Math.max(Xr + Xf, Lw, Htot + Hs), cam.az, cam.el);
  return escenaSVG(caras, C, { zoom: cam.zoom, px: cam.px, py: cam.py, defs, rotulos, lineas, pie: cam.informe ? '' : undefined,
    titulo: `Muro en perspectiva · tramo de ${f2(Lw)} m` + (terreno === 'oculto' ? '' : ' con el terreno') });
}
