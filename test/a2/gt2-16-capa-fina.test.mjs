/* GT2-16 · Levantamiento del fondo: una capa blanda más fina que el muestreo (cu 10 kPa de
   5,15 a 5,25 m bajo una excavación de 5 m, entre capas de cu 80) no se pierde. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const ID = 'GT2-16';
const m = modeloPorDefecto();
const s0 = m.estratos[0];
const arc = (e, cu) => ({ ...s0, e, dr: 'coh', cu, c: 5, phi: 22 });
m.estratos = [arc(5.15, 80), arc(0.10, 10), arc(20, 80)];
m.geom.H = 5;
const R = C.calcular(m);
const ch = C.chequeos(R);
console.log('   FSlev', ch.FSlev && ch.FSlev.toFixed(2), 'a', ch.zlev && ch.zlev.toFixed(2), 'm · sv', ch.sv.toFixed(1));
const esperado = 5.14 * 10 / ch.sv;
ok(ch.FSlev != null && Math.abs(ch.FSlev - esperado) < 1e-6, ID, `FS de levantamiento con la capa de cu 10: ${ch.FSlev && ch.FSlev.toFixed(2)} (esperado ${esperado.toFixed(2)})`);
ok(ch.zlev > 5.15 && ch.zlev < 5.25, ID, 'la profundidad que gobierna es la de la capa fina');
fin(ID);
