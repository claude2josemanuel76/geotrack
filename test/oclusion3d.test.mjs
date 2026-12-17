/* 3.20.0 · Las perspectivas se ven bien desde cualquier ángulo.
   En cada escena (pantalla con tablestacas, tirantes, codales y carriles; foso con codales,
   celosía y dos niveles; muro, zapata y losa con el terreno opaco y transparente) y desde 32
   puntos de vista, se comprueba en una rejilla de puntos de la lámina que la cara opaca que
   queda pintada encima es de verdad la más próxima al ojo (se calcula aparte, punto a punto,
   con la homografía de cada cara). Antes las caras se ordenaban por capas fijas y por
   distancia media, y desde muchos ángulos se veía lo de detrás por encima de lo de delante.
   Además, que los rótulos no se salen de la lámina. Ejecutar con: npm test */
import fs from 'node:fs';
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as P from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { vista3D } from '../src/js/ui/vista3d.js';
import { vistaFoso3D } from '../src/js/ui/fosovista.js';
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import { muro3D, camaraMuroInicial } from '../src/js/ui/muro/vista3d.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import { zapata3D, camaraZapataInicial } from '../src/js/ui/zapata/vista3d.js';
import * as Lo from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';
import { losa3D, camaraLosaInicial } from '../src/js/ui/losa/vista3d.js';
import { ultimaEscena, ordenPintado } from '../src/js/ui/pintor3d.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
console.log('HINCA Suite · oclusión de las perspectivas\n');

const caso = n => { const d = JSON.parse(fs.readFileSync(new URL('./a9/casos/' + n + '.hinca', import.meta.url), 'utf8')); return P.migrar(d.datos || d); };
const foso = extra => {
  const m = P.modeloPorDefecto(); m.tipo = 'foso'; m.geom.H = extra.H || 5; m.cargas.q = extra.q ?? 10;
  m.foso = { ...m.foso, B: 6, L: 8, zViga: 0.5, arriostramiento: 'codales', nB: 1, nL: 1, ...extra.foso };
  return [calcularFoso(m), m];
};
const escenas = {};
{ const m = P.modeloPorDefecto(); m.tipo = 'pantalla'; const R = calcular(m); escenas['pantalla-tablestacas'] = K => vista3D(R, K); }
{ const m = caso('T8'); const R = calcular(m); escenas['pantalla-tirantes'] = K => vista3D(R, K); }
{ const m = caso('C8'); const R = calcular(m); escenas['pantalla-codales'] = K => vista3D(R, { ...K, terreno: 'opaco' }); }
{ const m = caso('T8'); m.acero = { ...m.acero, elemento: 'carril' }; const R = calcular(m); escenas['carriles-tirantes'] = K => vista3D(R, K); }
{ const [F, m] = foso({}); escenas['foso-codales'] = K => vistaFoso3D(F, m, K); }
{ const [F, m] = foso({ H: 6, q: 30, foso: { B: 12, L: 16, nB: 3, nL: 2 } }); escenas['foso-celosia'] = K => vistaFoso3D(F, m, { ...K, terreno: 'oculto' }); }
{ const [F, m] = foso({ H: 8, foso: { niveles: [{ z: 4, arriostramiento: 'codales', nB: 1, nL: 1 }] } }); escenas['foso-2niveles'] = K => vistaFoso3D(F, m, { ...K, terreno: 'opaco' }); }
{ const m = Mu.modeloPorDefecto(), R = calcularMuro(m); for (const t of ['opaco', 'transparente']) escenas['muro-' + t] = K => muro3D(m, R.G, { ...camaraMuroInicial(), ...K }, t); }
{ const m = Za.modeloPorDefecto(), R = calcularZapata(m); for (const t of ['opaco', 'transparente']) escenas['zapata-' + t] = K => zapata3D(m, R, { ...camaraZapataInicial(), ...K }, t); }
{ const m = Lo.modeloPorDefecto(), R = calcularLosa(m); for (const t of ['opaco', 'transparente']) escenas['losa-' + t] = K => losa3D(m, R, { ...camaraLosaInicial(), ...K }, t); }

/* 32 puntos de vista: 8 acimuts × 4 picados, de −15° a casi cenital */
const vistas = [];
for (let i = 0; i < 8; i++) for (const el of [-14, 10, 40, 80]) vistas.push({ az: (i * 45 + 17) * Math.PI / 180, el: el * Math.PI / 180, zoom: 1, px: 0, py: 0 });

/* ---- geometría de la comprobación ---- */
const resta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const prod = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dentro2 = (Q, x, y) => {
  let d = false;
  for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
    if ((Q[i][1] > y) !== (Q[j][1] > y) && x < (Q[j][0] - Q[i][0]) * (y - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) d = !d;
  }
  return d;
};
/* homografía de la lámina al plano de la cara: de un punto (x, y) al punto 3D de la cara */
function resolver(A, b) {
  const n = b.length, M = A.map((f, i) => [...f, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-14) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((f, i) => f[n] / f[i]);
}
function homografia(P3, pr) {
  /* base del plano: origen P3[0], ejes e1, e2 */
  const o = P3[0];
  let e1 = resta(P3[1], o); const l1 = Math.hypot(...e1); e1 = e1.map(v => v / l1);
  let k = 2, nn = [0, 0, 0];
  for (; k < P3.length; k++) { nn = cruz(e1, resta(P3[k], o)); if (Math.hypot(...nn) > 1e-9) break; }
  if (Math.hypot(...nn) < 1e-9) return null;
  const e2 = cruz(nn, e1).map(v => v / Math.hypot(...nn));
  const pl = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const sc = pl.map(([u, v]) => pr([o[0] + u * e1[0] + v * e2[0], o[1] + u * e1[1] + v * e2[1], o[2] + u * e1[2] + v * e2[2]]));
  const A = [], b = [];
  pl.forEach(([u, v], i) => {
    const [x, y] = sc[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  });
  const h = resolver(A, b);
  if (!h) return null;
  return (x, y) => {
    const w = h[6] * x + h[7] * y + 1, u = (h[0] * x + h[1] * y + h[2]) / w, v = (h[3] * x + h[4] * y + h[5]) / w;
    return [o[0] + u * e1[0] + v * e2[0], o[1] + u * e1[1] + v * e2[1], o[2] + u * e1[2] + v * e2[2]];
  };
}

let peorCaso = { f: 1 }, peorAntes = 1;
for (const [nombre, f] of Object.entries(escenas)) {
  let acierto = 0, puntos = 0, peor = 1, fuera = 0, nRot = 0, malos = 0, aAntes = 0;
  for (const K of vistas) {
    const svg = f({ ...K });
    if (/NaN|Infinity|undefined/.test(svg)) malos++;
    const [W, HS] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
    /* los rótulos, dentro de la lámina */
    for (const m of svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)"/g)) {
      nRot++; const x = +m[1], y = +m[2];
      if (x < 0 || x > W || y < 6 || y > HS) fuera++;
    }
    const { E, pr } = ultimaEscena();
    const trozos = ordenPintado(E).filter(t => (t.c.op ?? 1) >= 0.999).map(t => ({ c: t.c, Q: t.P.map(pr) }));
    const caras = E.visibles.filter(v => (v.c.op ?? 1) >= 0.999).map(v => ({ c: v.c, Q: v.c.pts.map(pr), H: homografia(v.c.pts, pr) }));
    /* control: las mismas caras ordenadas como antes, por distancia media al ojo */
    const media = c => c.pts.reduce((s, p) => s + Math.hypot(...resta(p, E.ojo)), 0) / c.pts.length;
    const antes = caras.slice().sort((p, q) => media(q.c) - media(p.c));
    let a = 0, n = 0;
    for (let y = 4; y < HS; y += 9) for (let x = 4; x < W; x += 9) {
      /* lo pintado encima: el último trozo opaco que cubre el punto */
      let pint = null;
      for (let i = trozos.length - 1; i >= 0; i--) if (dentro2(trozos[i].Q, x, y)) { pint = trozos[i].c; break; }
      /* lo de verdad: la cara opaca más próxima al ojo en ese punto */
      let ver = null, dmin = Infinity, segunda = Infinity;
      for (const c of caras) {
        if (!c.H || !dentro2(c.Q, x, y)) continue;
        const q = c.H(x, y), d = Math.hypot(...resta(q, E.ojo));
        if (d < dmin) { segunda = dmin; dmin = d; ver = c.c; } else if (d < segunda) segunda = d;
      }
      if (!pint && !ver) continue;
      /* en las aristas y donde dos caras se tocan (distancias iguales) no hay quien decida */
      if (ver && Math.abs(segunda - dmin) < 1e-3 * dmin) continue;
      n++;
      if (pint === ver) a++;
      let pa = null;
      for (let i = antes.length - 1; i >= 0; i--) if (dentro2(antes[i].Q, x, y)) { pa = antes[i].c; break; }
      if (pa === ver) aAntes++;
    }
    acierto += a; puntos += n;
    const fr = n ? a / n : 1;
    if (fr < peor) peor = fr;
    if (fr < peorCaso.f) peorCaso = { f: fr, nombre, az: Math.round(K.az * 180 / Math.PI), el: Math.round(K.el * 180 / Math.PI) };
  }
  const fr = acierto / Math.max(puntos, 1), frA = aAntes / Math.max(puntos, 1);
  if (frA < peorAntes) peorAntes = frA;
  console.log(`${nombre.padEnd(22)} ${(100 * fr).toFixed(2).replace('.', ',')} % de ${puntos} puntos · peor vista ${(100 * peor).toFixed(2).replace('.', ',')} % · rótulos ${nRot - fuera}/${nRot} dentro · por distancia media ${(100 * frA).toFixed(2).replace('.', ',')} %`);
  ok(malos === 0, `${nombre}: sin NaN ni undefined en la lámina`);
  ok(fr >= 0.995, `${nombre}: lo pintado encima es lo de delante en el 99,5 % de los puntos (${(100 * fr).toFixed(2)} %)`);
  ok(peor >= 0.98, `${nombre}: y en cada vista al menos en el 98 % (peor ${(100 * peor).toFixed(2)} %)`);
  ok(fuera === 0, `${nombre}: ningún rótulo fuera de la lámina (${fuera})`);
}
/* la prueba distingue: con el orden de antes, alguna escena no llega */
ok(peorAntes < 0.995, `control: el orden por distancia media falla en alguna escena (${(100 * peorAntes).toFixed(2)} %)`);
if (peorCaso.nombre) console.log(`\npeor vista: ${peorCaso.nombre} az ${peorCaso.az}° el ${peorCaso.el}° → ${(100 * peorCaso.f).toFixed(2).replace('.', ',')} %`);

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
