/* Auditoría · R30 · Decisión del redactor (2026-12-10): el estado de servicio (fisuración,
   asientos, giros, distorsiones) no limita la valoración final de muro, zapata y losa:
   las líneas de servicio se informan y el dictamen solo cuenta las demás. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import * as Lo from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
const ult = R => R.comp.filter(x => !x.els && !x.info && !x.off && !x.recom).every(x => x.ok);

/* zapata con un asiento admitido de 1 mm: el asiento no cumple y la zapata sí */
{
  /* geometría manual: en automático el programa agranda la zapata hasta cumplir el asiento */
  const z = Za.modeloPorDefecto(); z.geom.modo = 'manual'; z.normativa.asiento = 1;
  const R = calcularZapata(z);
  const la = R.comp.find(x => x.els && /Asiento/.test(x.c));
  ok(la && !la.ok, 'zapata: el asiento de 1 mm no cumple');
  ok(R.ok === ult(R) && R.ok, 'zapata: cumple aunque el asiento no cumpla');
  ok(R.okServicio === false, 'zapata: el servicio queda informado como no cumplido');
}
/* losa con 1 mm de asiento admitido */
{
  const l = Lo.modeloPorDefecto(); l.normativa.asiento = 1;
  const R = calcularLosa(l);
  ok(R.comp.some(x => x.els && !x.ok), 'losa: alguna línea de servicio no cumple');
  ok(R.ok === ult(R), 'losa: el dictamen no cuenta el servicio');
}
/* muro: el dictamen es el de las líneas que no son de servicio */
for (const H of [3, 5]) {
  const m = Mu.modeloPorDefecto(); m.geom.H = H;
  const R = calcularMuro(m);
  ok(R.ok === ult(R), `muro ${H} m: el dictamen no cuenta el servicio`);
  ok(typeof R.okServicio === 'boolean', `muro ${H} m: el servicio se informa`);
}
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
