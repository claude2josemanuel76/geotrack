/* «Sin nivel freático» en todos los módulos: el agua queda fuera del cálculo,
   igual que si estuviera muy por debajo de todo, y con agua el resultado cambia. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { SIN_AGUA, nfDe } from '../src/js/core/agua.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import * as Zap from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import * as Losa from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';

let total = 0, fallos = 0;
const ok = (cond, msg) => { total++; if (!cond) { fallos++; console.log('  FALLO:', msg); } };
/* el resultado sin lo que repite los datos de entrada */
const limpio = R => JSON.stringify(R, (k, v) => (['agua', 'm', 'modelo', 'proyecto'].includes(k) ? undefined : v));
const clon = x => JSON.parse(JSON.stringify(x));

ok(nfDe({ agua: { nf: 2, sinAgua: true } }) === SIN_AGUA && nfDe({ agua: { nfT: 3 } }, 'nfT') === 3, 'nfDe');

for (const [nombre, mpd, calc, conAgua, lejos] of [
  ['muro', Muro.modeloPorDefecto, calcularMuro, a => { a.nfT = 1; a.nfI = 0.2; }, a => { a.nfT = SIN_AGUA; a.nfI = SIN_AGUA; }],
  ['zapata', Zap.modeloPorDefecto, calcularZapata, a => { a.nf = 0.5; }, a => { a.nf = SIN_AGUA; }],
  ['losa', Losa.modeloPorDefecto, calcularLosa, a => { a.nf = 0.2; }, a => { a.nf = SIN_AGUA; }],
]) {
  const mA = mpd(); conAgua(mA.agua);
  const mS = clon(mA); mS.agua.sinAgua = true;
  const mL = mpd(); lejos(mL.agua);
  const RA = calc(mA), RS = calc(mS), RL = calc(mL);
  ok(limpio(RS) === limpio(RL), nombre + ': sin nivel freático calcula como con el agua muy por debajo');
  ok(limpio(RS) !== limpio(RA), nombre + ': y con agua el resultado cambia');
  console.log(nombre, '· sin agua igual al agua lejana:', limpio(RS) === limpio(RL));
}

console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
