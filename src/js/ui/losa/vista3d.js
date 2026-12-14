/* ============================================================
   HINCA Suite · Losas · Perspectiva con órbita libre
   ------------------------------------------------------------
   La losa a su profundidad, con sus huecos y sus zonas de canto
   (recrecidos y fosos, que bajan por debajo de la cara inferior),
   el arranque de los pilares y de los muros, los pilotes y el
   terreno por estratos, transparente, opaco con el cuarto de
   delante retirado, u oculto. Es la misma escena que la de las
   zapatas (ui/escena3d.js).

   Ejes: x e y en planta (los de la losa), z hacia arriba con la
   superficie del terreno en z = 0. La cara inferior general de la
   losa queda a D bajo la superficie.
   ============================================================ */
import { camaraOrbita, caja, entreCotas, prismaSeccion, escenaSVG } from '../escena3d.js';
import { tramaSuelo, CAPAS, tono } from '../formas.js';
import { plantaDe } from '../../core/losa/planta.js';

const HORMIGON = '#b4bac3', PILAR = '#9aa3ad', MURO = '#a7afb9', PILOTE = '#b9a6c6', AGUA = '#4f8fd0';
const HUECO = '#5d6875';
const TRAZO = 'rgba(40,50,60,.35)';
const f2 = x => x.toFixed(2).replace('.', ',');

export const camaraLosaInicial = () => ({ az: 0.62, el: 0.50, zoom: 1, px: 0, py: 0 });

/* punto dentro de un polígono [{x, y}] (rayo horizontal) */
function dentroPol(pol, x, y) {
  let d = false;
  for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
    const a = pol[i], b = pol[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) d = !d;
  }
  return d;
}
const dentroRect = (r, x, y) => x > Math.min(r.x0, r.x1) && x < Math.max(r.x0, r.x1) && y > Math.min(r.y0, r.y1) && y < Math.max(r.y0, r.y1);

/**
 * La perspectiva de la losa.
 * @param {object} m        proyecto
 * @param {object} R        resultado o null (si se calculó el canto, su geometría)
 * @param {object} cam      {az, el, zoom, px, py, informe}
 * @param {string} terreno  'transparente', 'opaco' u 'oculto'
 * @returns {string|null}   el SVG, o null si la planta no tiene dimensiones
 */
export function losa3D(m, R, cam = camaraLosaInicial(), terreno = 'transparente') {
  const geom = R && R.canto && R.modelo ? R.modelo.geom : m.geom;
  let G;
  try { G = plantaDe(geom); } catch { return null; }
  const h = +G.h, D = +G.D;
  if (!(h > 0) || !(D >= 0)) return null;
  const pol = (G.poligono || []).filter(v => isFinite(+v.x) && isFinite(+v.y)).map(v => ({ x: +v.x, y: +v.y }));
  const partes = (G.partes || []).filter(r => [r.x0, r.y0, r.x1, r.y1].every(isFinite));
  const usaPol = pol.length >= 3;
  if (!usaPol && !partes.length) return null;
  const xsT = usaPol ? pol.map(v => v.x) : partes.flatMap(r => [r.x0, r.x1]);
  const ysT = usaPol ? pol.map(v => v.y) : partes.flatMap(r => [r.y0, r.y1]);
  const X0 = Math.min(...xsT), X1 = Math.max(...xsT), Y0 = Math.min(...ysT), Y1 = Math.max(...ysT);
  const Lx = X1 - X0, Ly = Y1 - Y0, Lmax = Math.max(Lx, Ly);
  if (!(Lx > 0) || !(Ly > 0)) return null;
  const zSup = -D + h;                                     // cara superior de la losa
  const zonas = (G.zonas || []).filter(z => +z.h > 0);
  const huecos = G.huecos || [];
  const hMax = Math.max(h, ...zonas.map(z => +z.h));
  const Hc = Math.max(0.8, 0.10 * Lmax);                    // arranque de pilares y muros
  const mg = Math.max(1.5, 0.12 * Lmax);                    // terreno alrededor
  const Hs = Math.max(2.5, 0.30 * Lmax, hMax - h + 2);      // terreno bajo la cara inferior
  const zFondo = -D - Hs;
  const caras = [];
  const mete = cs => cs.forEach(c => caras.push(c));
  const sol = { color: HORMIGON, orden: 5, trazo: TRAZO };

  /* --- la losa ---
     En planta se reparte en celdas por todos los bordes (partes, huecos y zonas), troceadas a
     no más de un décimo de la planta: cada celda maciza lleva su cara de arriba, la de abajo
     (a su canto) y los costados que dan a fuera o a una celda de menos canto. Así no se pintan
     caras interiores y el orden por distancia funciona. */
  const cortes = (vals, a, b) => {
    const v = [...new Set(vals.map(x => +(+x).toFixed(6)))].filter(x => x >= a - 1e-9 && x <= b + 1e-9).sort((p, q) => p - q);
    const out = [];
    const paso = Math.max(Lmax / 10, 0.4);
    for (let i = 0; i < v.length - 1; i++) {
      const n = Math.max(1, Math.ceil((v[i + 1] - v[i]) / paso - 1e-9));
      for (let k = 0; k < n; k++) out.push(v[i] + (v[i + 1] - v[i]) * k / n);
    }
    out.push(v[v.length - 1]);
    return out;
  };
  const bordes = (k0, k1) => [...partes.flatMap(r => [r[k0], r[k1]]), ...huecos.flatMap(r => [r[k0], r[k1]]),
    ...zonas.flatMap(r => [r[k0], r[k1]])];
  const xs = cortes(usaPol ? [...pol.map(v => v.x), ...bordes('x0', 'x1')] : bordes('x0', 'x1'), X0, X1);
  const ys = cortes(usaPol ? [...pol.map(v => v.y), ...bordes('y0', 'y1')] : bordes('y0', 'y1'), Y0, Y1);
  const nx = xs.length - 1, ny = ys.length - 1;
  /* canto de cada celda (0: no hay losa) */
  const canto = [];
  for (let i = 0; i < nx; i++) {
    canto.push([]);
    for (let j = 0; j < ny; j++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2;
      const hay = usaPol ? dentroPol(pol, x, y) : partes.some(r => dentroRect(r, x, y));
      if (!hay || huecos.some(r => dentroRect(r, x, y))) { canto[i].push(0); continue; }
      canto[i].push(Math.max(h, ...zonas.filter(z => dentroRect(z, x, y)).map(z => +z.h)));
    }
  }
  const cH = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? 0 : canto[i][j]);
  const cara = (pts, nor, luz) => caras.push({ pts, nor, fill: tono(HORMIGON, luz), orden: 5, op: 1, trazo: TRAZO });
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const c = canto[i][j]; if (!c) continue;
    const a = xs[i], b = xs[i + 1], p = ys[j], q = ys[j + 1], zi = zSup - c;
    cara([[a, p, zSup], [b, p, zSup], [b, q, zSup], [a, q, zSup]], [0, 0, 1], 1.06);
    cara([[a, q, zi], [b, q, zi], [b, p, zi], [a, p, zi]], [0, 0, -1], 0.72);
    /* costados: hasta la cara inferior de la vecina (o entera si no hay vecina) */
    const lado = (vec, pts2, nor, luz) => {
      const zb = vec ? zSup - vec : zSup;
      if (zb <= zi + 1e-9) return;
      cara(pts2(zi, zb), nor, luz);
    };
    lado(cH(i - 1, j), (z0, z1) => [[a, q, z0], [a, p, z0], [a, p, z1], [a, q, z1]], [-1, 0, 0], 0.86);
    lado(cH(i + 1, j), (z0, z1) => [[b, p, z0], [b, q, z0], [b, q, z1], [b, p, z1]], [1, 0, 0], 0.86);
    lado(cH(i, j - 1), (z0, z1) => [[a, p, z0], [b, p, z0], [b, p, z1], [a, p, z1]], [0, -1, 0], 0.80);
    lado(cH(i, j + 1), (z0, z1) => [[b, q, z0], [a, q, z0], [a, q, z1], [b, q, z1]], [0, 1, 0], 0.80);
  }
  /* con planta por contorno las celdas del borde son escalonadas: la tapa exacta del contorno
     encima (un poco por encima, para que tape el escalonado) */
  if (usaPol) {
    const pts = pol.map(v => [v.x, v.y, zSup + 0.002]);
    caras.push({ pts, nor: [0, 0, 1], fill: tono(HORMIGON, 1.06), orden: 6, op: 1, trazo: 'rgba(40,50,60,.6)' });
    huecos.forEach(r => caras.push({ pts: [[r.x0, r.y0, zSup + 0.004], [r.x1, r.y0, zSup + 0.004], [r.x1, r.y1, zSup + 0.004], [r.x0, r.y1, zSup + 0.004]],
      nor: [0, 0, 1], fill: HUECO, orden: 6, op: 1, trazo: TRAZO }));
  }

  /* --- pilares, muros y pilotes ---
     Lo que está encima de la losa se pinta después de ella si la cámara mira desde arriba, y
     lo de debajo (pilotes), antes; mirando desde abajo, al revés. Así la losa tapa lo que debe
     aunque las caras sean grandes. */
  const cargas = m.cargas || {};
  const C0 = camaraOrbita([(X0 + X1) / 2, (Y0 + Y1) / 2, -D], 2.6 * Math.max(Lx + 2 * mg, Ly + 2 * mg, Hs + D + Hc), cam.az, cam.el);
  const desdeArriba = C0.o.z > zSup;
  const encima = desdeArriba ? 6 : 4, debajo = desdeArriba ? 4 : 6;
  (cargas.pilares || []).forEach(p => {
    const bx = +p.bx > 0 ? +p.bx : 0.4, by = +p.by > 0 ? +p.by : 0.4;
    if (!isFinite(+p.x) || !isFinite(+p.y)) return;
    mete(caja(+p.x - bx / 2, +p.y - by / 2, zSup, +p.x + bx / 2, +p.y + by / 2, zSup + Hc, { ...sol, color: PILAR, orden: encima, trozo: 0.5 }));
  });
  (cargas.lineas || []).forEach(l => {
    if (![l.x0, l.y0, l.x1, l.y1].every(v => isFinite(+v))) return;
    const dx = +l.x1 - +l.x0, dy = +l.y1 - +l.y0, L = Math.hypot(dx, dy);
    if (L < 1e-6) return;
    const t = Math.max(+l.t || 0.25, 0.15), alto = +l.hw > 0 ? Math.min(+l.hw, Hc) : Hc * 0.6;
    const u = [dx / L, dy / L], n = [-u[1], u[0]];
    /* sección (n, z) extruida a lo largo del muro */
    const a3 = (s, z, tt) => [+l.x0 + n[0] * s + u[0] * tt, +l.y0 + n[1] * s + u[1] * tt, z];
    mete(prismaSeccion([[-t / 2, zSup], [t / 2, zSup], [t / 2, zSup + alto], [-t / 2, zSup + alto]], a3, 0, L, [u[0], u[1], 0],
      { ...sol, color: MURO, orden: encima, trozo: 0.6 }));
  });
  ((m.subsuelo || {}).pilotes || []).forEach(p => {
    if (!isFinite(+p.x) || !isFinite(+p.y)) return;
    const r = (+p.D > 0 ? +p.D : 0.6) / 2;
    const c = Math.max(h, ...zonas.filter(z => dentroRect(z, +p.x, +p.y)).map(z => +z.h));
    const sec = Array.from({ length: 10 }, (_, k) => [r * Math.cos(2 * Math.PI * k / 10), r * Math.sin(2 * Math.PI * k / 10)]);
    mete(prismaSeccion(sec, (u, v, z) => [+p.x + u, +p.y + v, z], zFondo + 0.3, zSup - c, [0, 0, 1],
      { color: PILOTE, orden: debajo, trazo: 'rgba(90,60,110,.45)', trozo: 0.8 }));
  });

  /* --- el terreno por estratos, desde la superficie --- */
  const estratos = m.estratos || [];
  const TR = estratos.map((s, i) => tramaSuelo(i, s.dr, 'l3d'));
  const defs = TR.map(t => t.def).join('');
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
  const C = C0;
  const TX0 = X0 - mg, TX1 = X1 + mg, TY0 = Y0 - mg, TY1 = Y1 + mg;
  if (terreno !== 'oculto' && estratos.length) {
    const opaco = terreno === 'opaco', op = opaco ? 1 : 0.16, orden = opaco ? 5 : 8;
    const sx = C.o.x < cx ? -1 : 1, sy = C.o.y < cy ? -1 : 1;
    /* opaco: se retira el cuarto que da a la cámara */
    const plantas = opaco
      ? [[sx < 0 ? cx : TX0, sx < 0 ? TX1 : cx, TY0, TY1], [sx < 0 ? TX0 : cx, sx < 0 ? cx : TX1, sy < 0 ? cy : TY0, sy < 0 ? TY1 : cy]]
      : [[TX0, TX1, TY0, TY1]];
    let z = 0;
    estratos.forEach((s, i) => {
      const zTop = z, zBot = i === estratos.length - 1 ? zFondo : z - (+s.e || 0);
      z -= +s.e || 0;
      if (zTop <= zFondo) return;
      const z0 = Math.max(zBot, zFondo);
      plantas.forEach(([x0, x1, y0, y1]) => {
        const P = entreCotas([[x0, zFondo], [x1, zFondo], [x1, 0], [x0, 0]], z0, zTop);
        if (!P) return;
        mete(prismaSeccion(P, (u, v, t) => [u, t, v], y0, y1, [0, 1, 0],
          { color: CAPAS[i % CAPAS.length], orden, op, tapa: `url(#${TR[i].id})`,
            trazo: opaco ? 'rgba(90,102,114,.2)' : 'rgba(90,102,114,.08)', trozo: Math.max(1.2, Lmax / 8) }));
      });
    });
    const zw = -(+((m.agua || {}).nf));
    if (!opaco && isFinite(zw) && zw < 0 && zw > zFondo) {
      const q = [[TX0, TY0, zw], [TX1, TY0, zw], [TX1, TY1, zw], [TX0, TY1, zw]];
      caras.push({ pts: q, nor: [0, 0, 1], fill: AGUA, op: 0.28, orden: 5, trazo: 'rgba(40,90,150,.6)' });
      caras.push({ pts: q.slice().reverse(), nor: [0, 0, -1], fill: AGUA, op: 0.28, orden: 5, trazo: 'rgba(40,90,150,.6)' });
    }
  }

  const rotulos = [
    { p: [cx, Y0 - 0.15, zSup - h - 0.3], t: `Lx = ${f2(Lx)} m` },
    { p: [X1 + 0.15, cy, zSup - h - 0.3], t: `Ly = ${f2(Ly)} m`, anc: 'start' },
    { p: [X0 - 0.15, Y0, zSup - h / 2], t: `h = ${f2(h)} m`, anc: 'end' },
  ];
  return escenaSVG(caras, C, {
    zoom: cam.zoom, px: cam.px, py: cam.py, defs, rotulos,
    titulo: 'Losa de cimentación en perspectiva' + (terreno === 'oculto' ? '' : ' con el terreno')
      + ` · cara inferior a ${f2(D)} m bajo la superficie`,
    pie: cam.informe ? '' : undefined,
  });
}
