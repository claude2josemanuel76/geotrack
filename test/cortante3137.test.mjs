/* 3.13.7 · Estado límite de cortante de los elementos de acero (core/cortante.js):
   resistencia plástica y abolladura, áreas de cortante, interacción con la flexión a lo
   largo de la ley, catálogos con espesores, línea de verificación y su referencia. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { factorAlma, espesoresTablestaca, vRdTablestaca, vRdElemento, comprobarLey, comprobarViga } from '../src/js/core/cortante.js';
import { PERFILES, VIGAS } from '../src/js/core/catalogos.js';
import * as P from '../src/js/core/proyecto.js';
import { calcular } from '../src/js/core/calculo.js';
import { calcularFoso } from '../src/js/core/foso.js';
import { trazar } from '../src/js/core/traza.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const cerca = (a, b, t = 1e-6) => Math.abs(a - b) <= t * Math.max(1, Math.abs(b));

ok(cerca(factorAlma(40, 10, 275), 1 / Math.sqrt(3)), 'alma robusta: resistencia plástica fy/√3');
const lw = 0.346 * 150 * Math.sqrt(355 / 210000);
ok(cerca(factorAlma(150, 1, 355), 0.48 / lw), 'alma esbelta: 0,48·fy/λw (EN 1993-1-3)');

const heb = VIGAS.find(v => v.nom === 'HEB 100');
ok(heb && heb.tw === 6 && heb.tf === 10, 'vigas: HEB 100 con tw 6 y tf 10 de tabla');
ok(VIGAS.every(v => v.tw > 0 && v.tf > 0), 'todas las vigas con espesores');
ok(VIGAS.find(v => v.nom === '2 UPN 200').almas === 2, 'los 2 UPN con dos almas');
const sadm = 275 / 1.05;
ok(cerca(vRdElemento(heb, 275, sadm).VRd, (100 - 20) * 6 * sadm / Math.sqrt(3) / 1000), 'Vb,Rd del HEB 100 = (h − 2tf)·tw·fy/(√3·γM0)');

ok(PERFILES.every(t => (t.tf > 0 && t.tw > 0) || t.e > 0), 'todas las tablestacas con espesores (de catálogo o estimados)');
const az = PERFILES.find(t => t.nom === 'AZ 26-700');
ok(az && az.espesorEstimado && az.tw > 10 && az.tw < 14, 'AZ 26-700: espesor estimado plausible (ficha 12,2 mm)');
const zn = PERFILES.find(t => t.nom === 'ZN 31/6');
const V = vRdTablestaca(zn, 270, 180);
ok(cerca(V.VRd, 6 * (305 - 6) * 1000 / 825 * 180 / Math.sqrt(3) / 1000, 1e-9), 'ZN 31/6: Av = tw·(h − tf)·1000/b');
ok(espesoresTablestaca({ W: 2000, h: 450, fam: 'PU', nom: 'X' }).estimado, 'sin espesores se estiman');

/* ley de prueba: M = 100·z (V = 100 constante) */
const E = { zs: [0, 1, 2, 3], Ms: [0, 100, 200, 300] };
const c1 = comprobarLey(E, 400, 1000);
ok(cerca(c1.VEd, 100) && !c1.interaccion && c1.cumple, 'VEd ≤ 0,5·VRd: sin interacción');
const c2 = comprobarLey(E, 150, 320);
const rho = (2 * 100 / 150 - 1) ** 2;
ok(c2.interaccion && cerca(c2.interaccion.rho, rho) && c2.interaccion.uso > 1 && !c2.cumple, 'VEd > 0,5·VRd: M ≤ (1 − ρ)·MRd falla');
ok(comprobarLey(E, 90, 1e9).cumple === false, 'VEd > VRd no cumple');
ok(cerca(comprobarLey(E, 400, 1000, 2).VEd, 200), 'elemento discreto: por la separación');
ok(comprobarViga(heb, 10, 275, sadm, 100).cumple && !comprobarViga(heb, 80, 275, sadm, 100).cumple, 'viga: cumple y no cumple');

const cv = comprobarViga(heb, 80, 275, sadm, 247);
ok(cv.rho <= 1 && cerca(cv.usoMV, cv.usoV) && cv.usoMV < 2 && !cv.cumple, 'VEd > Vb,Rd: ρ acotado y uso finito (antes daba 10¹³ %)');
const c3 = comprobarLey(E, 90, 320);
ok(c3.interaccion.rho <= 1 && c3.interaccion.uso < 2 && !c3.cumple, 'ley con VEd > Vb,Rd: uso finito');
const m = P.modeloPorDefecto(), R = calcular(m);
const lin = R.dic.R.find(l => l.c === 'Cortante de la tablestaca');
ok(lin && /VEd = .* frente a Vb,Rd/.test(lin.v), 'la pantalla lleva la línea de cortante');
const tr = trazar([lin])[0];
ok(/1993-5.*5\.2\.2/.test(tr.traza.ref) && /Vb,Rd/.test(tr.traza.formula), 'trazabilidad con su referencia de acero (no la del hormigón)');

const mf = P.modeloPorDefecto(); mf.tipo = 'foso'; mf.geom.H = 5;
mf.foso = { ...mf.foso, B: 6, L: 8, arriostramiento: 'codales', nB: 1, nL: 1 };
const F = calcularFoso(mf);
ok(F.vigaElegida && F.vigaElegida.cortante && F.vigaElegida.cortante.VEd > 0, 'el foso comprueba el cortante de la viga');
/* 3.13.9 · el cortante es el del modelo, no la pendiente media de la ley guardada */
const Ep = { zs: [0, 0.1, 0.2], Ms: [0, 5, 20], Vs: [0, 100, 200] };   // M = 500·z², V = 1000·z (GT2-06)
const cp = comprobarLey(Ep, 170, 1e9);
ok(cerca(cp.VEd, 200) && !cp.cumple, 'M = 500·z²: VEd = 200 (no 150 de la pendiente media) y con VRd 170 no cumple');
ok(comprobarLey({ zs: [], Ms: [] }, 100, 100).cumple === false, 'ley vacía: no favorable');
ok(comprobarLey({ zs: [0, 1, 2], Ms: [0, NaN, 3] }, 100, 100).cumple === false, 'ley con NaN: no favorable');
ok(comprobarLey({ zs: [0, 2, 1], Ms: [0, 1, 2] }, 100, 100).cumple === false, 'ley mal ordenada: no favorable');
ok(comprobarLey({ zs: [0, 1], Ms: [0, 1] }, Infinity, 100).cumple === false, 'resistencia no finita: no favorable');
ok(comprobarLey(E, 400, 1000, 0).cumple === false, 'escala no positiva: no favorable');
const Rv = calcular(P.modeloPorDefecto());
const lv = Rv.dic.R.find(l => l.c === 'Cortante de la tablestaca');
const vmod = Rv.gob.tab.E.Vmax;
ok(vmod > 0 && lv.v.includes(String(Math.round(vmod * 10) / 10).replace('.', ',')), 'voladizo: el VEd de la nota es el máximo exacto del modelo (' + vmod.toFixed(1) + ' kN/m)');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
