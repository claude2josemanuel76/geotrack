/* Auditoría · GT-22 · Parámetros geotécnicos inválidos.
   Lo del auditor (φ 90, c −10, γsat ∞, espesor ∞) y los errores de unidades, repetido en
   pantalla, muro, zapata y losa: validar() tiene que rechazarlos (es lo que la interfaz
   usa para no calcular), y todo el catálogo de suelos tiene que seguir siendo válido. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as Z from '../src/js/core/zapata/modelo.js';
import * as M from '../src/js/core/muro/modelo.js';
import * as L from '../src/js/core/losa/modelo.js';
import * as P from '../src/js/core/proyecto.js';
import { SUELOS } from '../src/js/core/catalogos.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const MODS = { pantalla: P, muro: M, zapata: Z, losa: L };
const malos = [
  ['phi', 90], ['phi', -5], ['c', -10], ['cu', -1], ['gs', Infinity], ['e', Infinity], ['e', 0], ['e', -1],
  ['g', 1800], ['g', 1.8], ['g', NaN], ['g', 'abc'], ['E', 30000], ['E', -5], ['nu', 0.6], ['dd', 1.5], ['N', -3], ['kh', -100],
];
for (const [nom, Mod] of Object.entries(MODS)) {
  ok(Mod.validar(Mod.modeloPorDefecto()).length === 0, `${nom}: control válido`);
  for (const [k, v] of malos) {
    const m = Mod.modeloPorDefecto(); m.estratos[0][k] = v;
    const e = Mod.validar(m);
    ok(e.length > 0, `${nom}: ${k} = ${String(v)} se acepta`);
  }
  /* γsat < γ */
  { const m = Mod.modeloPorDefecto(); m.estratos[0].gs = m.estratos[0].g - 1; ok(Mod.validar(m).length > 0, `${nom}: γsat < γ se acepta`); }
  /* sin estratos */
  { const m = Mod.modeloPorDefecto(); m.estratos = []; ok(Mod.validar(m).length > 0, `${nom}: sin estratos se acepta`); }
  /* todos los suelos del catálogo valen */
  { const m = Mod.modeloPorDefecto(); m.estratos = SUELOS.map(s => ({ ...s, e: 1 })); const e = Mod.validar(m).filter(x => /Estrato/.test(x));
    ok(e.length === 0, `${nom}: el catálogo de suelos da errores: ${e.slice(0, 2).join(' · ')}`); }
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
