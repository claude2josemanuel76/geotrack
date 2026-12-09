/* Auditoría · GT-10 · Enfoques del EC7.
   Vectores de coeficientes de cada enfoque (EN 1997-1, anexo A) y su asignación por
   comprobación; la estabilidad global no puede hacerse con M1 y FS ≥ 1,0 (sin margen):
   va con su enfoque (3 del Anejo Nacional por defecto: A2 + M2 + R3). */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import * as C from '../src/js/core/calculo.js';
const { calcular, exigencias, estabilidadGlobal, estratosDeCalculo } = C;

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const v = E => [E.gG, E.gQ, E.gPhi, E.gC, E.gCu, E.gR].join(' ');
/* vectores de EN 1997-1 anexo A (A.3, A.4, A.13 para pantallas) */
const ref = { '1-1': '1.35 1.5 1 1 1 1', '1-2': '1 1.3 1.25 1.25 1.4 1', '2': '1.35 1.5 1 1 1 1.4', '3': '1 1.3 1.25 1.25 1.4 1' };
for (const [da, vec] of Object.entries(ref)) ok(v(exigencias({ marco: 'ec7', da })) === vec, `enfoque ${da}: ${v(exigencias({ marco: 'ec7', da }))} frente a ${vec}`);
const E2 = exigencias({ marco: 'ec7', da: '2' });
ok(!!E2.edicion && /1997-1/.test(E2.edicion) && /Anejo Nacional/.test(E2.edicion), 'edición y Anejo Nacional fijados');
ok(Array.isArray(E2.asignacion) && E2.asignacion.some(([k]) => /global/i.test(k)) && E2.asignacion.some(([k]) => /HYD/.test(k)), 'enfoque asignado por comprobación');
ok(E2.global && E2.global.gPhi === 1.25 && E2.glo === 1.0, 'DA2: la global va con M2 (enfoque 3) y FS ≥ 1,0');
const E2b = exigencias({ marco: 'ec7', da: '2', daGlobal: '2' });
ok(E2b.global && E2b.global.gPhi === 1 && E2b.glo === 1.1, 'global con el enfoque 2: M1 y γR;e = 1,1');

/* resultado: con DA2 la global no puede ser la del suelo sin minorar con FS ≥ 1 */
const m = modeloPorDefecto(); m.normativa.marco = 'ec7'; m.normativa.da = '2';
const R = calcular(m, { rapido: true });
const gChar = estabilidadGlobal(R.inp, R.estratosCar, R.gob.P, R.D);
const est2 = estratosDeCalculo(R.estratosCar, { gPhi: 1.25, gC: 1.25, gCu: 1.4 });
ok(R.glob.crit.FS < gChar.crit.FS - 0.1, `DA2: FS de la global con M2 (${R.glob.crit.FS.toFixed(3)}) por debajo del de M1 (${gChar.crit.FS.toFixed(3)})`);
const r = gChar.crit.FS / R.glob.crit.FS;
ok(r > 1.1 && r < 1.4, `el cociente M1/M2 (${r.toFixed(3)}) es el de minorar tan φ′ por 1,25`);
ok(R.dic.R.some(x => /Estabilidad global/.test(x.c)), 'la línea de la global sigue en el dictamen');
/* CTE: sin cambios */
const Rc = calcular(modeloPorDefecto(), { rapido: true });
ok(!Rc.EX.global && Rc.EX.glo === 1.8, 'CTE: la global con FS ≥ 1,8 y el terreno característico, como siempre');
console.log('DA2 → global M2:', R.glob.crit.FS.toFixed(3), '· con M1 (antes):', gChar.crit.FS.toFixed(3), '· exigido', R.EX.glo);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
