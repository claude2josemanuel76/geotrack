/* Auditoría · GT-15 · Giro frente a distorsión angular.
   Dos apoyos con asientos conocidos: la distorsión entre ellos y el giro de cada zapata
   son independientes; los límites son configurables y van con su referencia. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as M from '../src/js/core/zapata/modelo.js';
import * as Z from '../src/js/core/zapata/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
ok(typeof Z.distorsionAngular === 'function', 'falta la distorsión angular entre apoyos');
const dis = Z.distorsionAngular || (() => NaN);
/* 1 · analítico: 20 y 8 mm a 6 m → 12/6000 = 1/500 */
ok(Math.abs(dis(20, 8, 6) - 1 / 500) < 1e-12, 'distorsión 20 frente a 8 mm en 6 m = 1/500');
ok(dis(8, 20, 6) === dis(20, 8, 6), 'no depende del orden');
const linea = (R, re) => R.comp.find(x => re.test(x.c));
const calc = n => { const m = M.modeloPorDefecto(); Object.assign(m.normativa, n); return Z.calcularZapata(m); };
const R0 = calc({});
const s = R0.as.sChar * 1000, giro = Math.max(R0.as.giroX, R0.as.giroY);
/* 2 · mismo asiento en el vecino: distorsión nula aunque la zapata gire */
const Rig = calc({ vecino: { luz: 5, asiento: s } });
const lI = linea(Rig, /Distorsión angular/);
ok(lI && lI.ok && /sin asiento diferencial/.test(lI.v), `vecino con el mismo asiento (${s.toFixed(2)} mm): distorsión nula, ${lI && lI.v}`);
/* 3 · vecino con asiento conocido: distorsión |s − sv|/L, y el giro no cambia */
const sv = s + 10, L = 4;
const Rd = calc({ vecino: { luz: L, asiento: sv } });
const lD = linea(Rd, /Distorsión angular/);
ok(lD && !lD.ok && lD.e === '≤ 1/500', `10 mm en 4 m = 1/400 > 1/500 (reticulada): no cumple · ${lD && lD.v}`);
ok(Math.max(Rd.as.giroX, Rd.as.giroY) === giro, 'el giro de la zapata no depende del vecino');
/* 4 · el límite depende del tipo de estructura y es configurable */
const Ri = calc({ vecino: { luz: L, asiento: sv }, estructura: 'isostatica' });
ok(linea(Ri, /Distorsión angular/)?.ok && linea(Ri, /Distorsión angular/)?.e === '≤ 1/300', 'isostática: 1/400 ≤ 1/300 cumple');
const Rp = calc({ vecino: { luz: L, asiento: sv }, estructura: 'isostatica', distorsion: 1000 });
ok(!linea(Rp, /Distorsión angular/)?.ok && /propio/.test(linea(Rp, /Distorsión angular/)?.n), 'límite propio 1/1000: no cumple y se dice que es propio');
ok(/tabla 2\.2/.test(lD?.n), 'la referencia del límite es la tabla 2.2 del CTE');
/* 5 · giro de la propia zapata: independiente de la distorsión, con su justificación */
const Rg = calc({ giro: 5000, giroRef: 'Maquinaria sensible (fabricante)' });
const lG = linea(Rg, /Giro de la propia zapata/);
const giroG = Math.max(Rg.as.giroX, Rg.as.giroY);
ok(lG && (giroG <= 1 / 5000 + 1e-12) === lG.ok && /fabricante/.test(lG.n), `giro ${giroG.toExponential(2)} frente a 1/5000 con su justificación (la zapata se dimensiona para él)`);
ok(!linea(Rg, /Distorsión angular/) && (Rg.avisos || []).some(a => /distorsión angular entre apoyos/.test(a)), 'sin vecino: la distorsión no se comprueba y se avisa');
console.log(`asiento ${s.toFixed(2)} mm · giro 1/${Math.round(1 / giro)} · ${lD && lD.v}`);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
