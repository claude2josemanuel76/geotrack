/* Auditoría · GT-21 · Motor de zapatas con cargas vacías: lista vacía, ausente, nula, con un
   caso nulo o con números no válidos → error estructurado, sin excepción y sin «cumple». */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as M from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const casos = {
  'lista vacía': m => { m.cargas.casos = []; },
  'lista ausente': m => { delete m.cargas.casos; },
  'cargas ausentes': m => { delete m.cargas; },
  'lista nula': m => { m.cargas.casos = null; },
  'caso nulo': m => { m.cargas.casos = [null]; },
  'N no numérico': m => { m.cargas.casos[0].NG = 'abc'; m.cargas.casos[0].NQ = 0; },
  'momento NaN': m => { m.cargas.casos[0].MxG = NaN; },
};
for (const [nombre, f] of Object.entries(casos)) {
  const m = M.modeloPorDefecto(); f(m);
  let R = null, exc = null, errV = null;
  try { R = calcularZapata(m); } catch (e) { exc = e; }
  try { errV = M.validar(m); } catch (e) { errV = e; }
  ok(!exc, `${nombre}: sin excepción en el motor${exc ? ' (' + exc.message + ')' : ''}`);
  ok(R && R.ok === false && R.error && R.error.codigo === 'CARGAS' && R.error.mensajes.length > 0, `${nombre}: error estructurado`);
  ok(R && R.comp && R.comp.some(l => l.noResuelto && !l.ok), `${nombre}: no se da por bueno`);
  ok(Array.isArray(errV) && errV.length > 0, `${nombre}: validar lo detecta sin excepción`);
}
const R = calcularZapata(M.modeloPorDefecto());
ok(R.V && !R.error && M.validar(M.modeloPorDefecto()).length === 0, 'cargas válidas: se calcula normalmente');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
