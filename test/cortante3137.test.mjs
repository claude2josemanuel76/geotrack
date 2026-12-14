/* 3.13.7 · Estado límite de cortante de los elementos de acero (core/cortante.js):
   resistencia plástica y abolladura, áreas de cortante, interacción con la flexión a lo
   largo de la ley, catálogos con espesores, línea de verificación y su referencia. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { factorAlma, espesoresTablestaca, vRdTablestaca, vRdElemento, comprobarLey, comprobarViga, almasTablestaca } from '../src/js/core/cortante.js';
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
ok(comprobarViga(heb, [{ V: 10, sM: 80, sN: 20 }], 275, sadm).cumple && !comprobarViga(heb, [{ V: 80, sM: 80, sN: 20 }], 275, sadm).cumple, 'viga: cumple y no cumple');

const cv = comprobarViga(heb, [{ V: 80, sM: 200, sN: 47 }], 275, sadm);
ok(cv.rho <= 1 && cerca(cv.usoMV, cv.usoV) && cv.usoMV < 2 && !cv.cumple, 'VEd > Vb,Rd: ρ acotado y uso finito (antes daba 10¹³ %)');
const c3 = comprobarLey(E, 90, 320);
/* Auditoría VI (GT3-01): con ρ = 1 la resistencia residual a flexión es nula y el uso es infinito
   de forma explícita (antes de 3.13.7 salía 10¹³ % por la división; en 3.13.7–3.14.1 se acotaba) */
ok(c3.interaccion.rho <= 1 && c3.interaccion.uso === Infinity && !c3.cumple, 'ley con VEd > Vb,Rd: resistencia residual nula, uso infinito y no cumple');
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
/* 3.13.11 · la interacción reduce solo el alma */
const heb280 = { nom: 'HEB 280', h: 280, b: 280, tw: 10.5, tf: 18, A: 131.4, Wy: 1376 };
const RH = vRdElemento(heb280, 275, 275 / 1.05);
ok(RH.fAlma > 0.05 && RH.fAlma < 0.12, 'HEB 280: el alma aporta un ' + (100 * RH.fAlma).toFixed(1) + ' % del módulo');
const Ei = { zs: [0, 1], Ms: [0, 100], Vs: [0, 0.875 * 400] };        // ρ = 0,5625
const ci = comprobarLey(Ei, 400, 200, 1, 0.1);
/* Auditoría VI (GT3-01): el uso es el mayor de V/VRd y de la flexión reducida, sin saltos
   favorables al pasar de 0,5·VRd; la flexión reduce solo el alma */
ok(cerca(ci.interaccion.uso, Math.max(0.875, 100 / ((1 - 0.5625 * 0.1) * 200))) && 100 / ((1 - 0.5625 * 0.1) * 200) < 0.875,
   'uso = máx(V/VRd, MEd/((1 − ρ·fAlma)·Mc,Rd)), con la reducción solo del alma');
/* 3.13.11 · almas por pila: U dos, Z una, dudosas una */
ok(almasTablestaca({ fam: 'PU', nom: 'PU 18' }) === 2 && almasTablestaca({ fam: 'GU', nom: 'GU 6N' }) === 2
  && almasTablestaca({ fam: 'Larssen', nom: 'Larssen 603' }) === 2 && almasTablestaca({ fam: 'Omega', nom: 'Omega 2' }) === 2, 'U: dos almas por pila');
ok(almasTablestaca({ fam: 'AZ', nom: 'AZ 18' }) === 1 && almasTablestaca({ fam: 'Zeta', nom: 'Z 1' }) === 1
  && almasTablestaca({ fam: 'KL Ischebeck', nom: 'KL III' }) === 1 && almasTablestaca({ fam: 'Chapa KANALA', nom: 'KD VI/6' }) === 1, 'Z y dudosas: una');
const pu = { fam: 'PU', nom: 'PU 18', h: 430, b: 600, W: 1800, tf: 11.2, tw: 9 };
ok(cerca(vRdTablestaca(pu, 355, 355).Av, 2 * 9 * (430 - 11.2) * 1000 / 600), 'PU 18: Av = 2·tw·(h − tf)·1000/b');
/* 3.13.11 · pared con apoyo (Winkler): el cortante de cada tramo es el de su pendiente */
{ const m = P.modeloPorDefecto(); m.geom.H = 6; m.geom.apoyos = [{ z: 0.5, tipo: 'codal', k: 50000 }];
  const Ew = calcular(m).gob.tab.E; let mal = 0;
  for (let i = 1; i < Ew.zs.length; i++) { const d = (Ew.Ms[i] - Ew.Ms[i - 1]) / (Ew.zs[i] - Ew.zs[i - 1]);
    if (Math.abs(Math.abs(d) - Math.abs(Ew.Vs[i])) > 0.05 * Math.max(1, Math.abs(d))) mal++; }
  ok(mal === 0, 'Winkler: cortante y momento del mismo tramo (' + mal + ' tramos desfasados)'); }
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
