/* Auditoría · GT-16 · Durabilidad, con la decisión del redactor de R27 (2026-12-10):
   recubrimiento SIEMPRE 50 mm en todas las caras y la clase de exposición fuera del cálculo
   (fisura wmáx 0,3 mm). La matriz de clases queda solo como referencia. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
const D = await import('../src/js/core/durabilidad.js').catch(() => ({}));
import * as Mu from '../src/js/core/muro/modelo.js';
import { calcularMuro } from '../src/js/core/muro/calculo.js';
import * as Za from '../src/js/core/zapata/modelo.js';
import { calcularZapata } from '../src/js/core/zapata/calculo.js';
import * as Lo from '../src/js/core/losa/modelo.js';
import { calcularLosa } from '../src/js/core/losa/calculo.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };
ok(D.RECUBRIMIENTO_FIJO === 50 && D.WMAX_FIJO === 0.3, 'recubrimiento fijo 50 mm y wmáx 0,3 mm');
const muro = (amb, mat = {}) => { const m = Mu.modeloPorDefecto(); m.geom.modo = 'manual'; Object.assign(m.material, { ambiente: amb }, mat); return m; };
const firma = R => JSON.stringify(R.comp.map(x => [x.c, x.v, x.ok]));
/* la clase no cambia nada, ni siquiera una desconocida o no soportada */
const base = calcularMuro(muro('XC2'));
for (const id of ['XC1', 'XS3', 'XF3', 'XA3', 'XZ9', undefined]) {
  const R = calcularMuro(muro(id));
  ok(firma(R) === firma(base), `muro ${id}: mismo resultado que XC2`);
  ok(!Mu.validar(muro(id)).some(e => /exposición/i.test(e)), `muro ${id}: validar no la bloquea`);
}
/* los recubrimientos escritos en el proyecto no cuentan: siempre 50 */
const R35 = calcularMuro(muro('XC2', { rec: 35, recZ: 80 }));
ok(R35.V.ctx.mat.rec === 50 && R35.V.ctx.mat.recZ === 50 && firma(R35) === firma(base), 'muro: rec 35 y 80 escritos → 50 y 50, mismo resultado');
ok(R35.V.ctx.mat.amb.wmax === 0.3, 'muro: wmáx 0,3');
const z = Za.modeloPorDefecto(); z.material.rec = 30; z.material.ambiente = 'XS3';
const Rz = calcularZapata(z);
ok(Rz.arm.mat.rec === 50, 'zapata: recubrimiento 50');
const l = Lo.modeloPorDefecto(); l.material.recInf = 20; l.material.recSup = 90; l.material.ambiente = 'XD3';
const Rl = calcularLosa(l);
ok(Rl.mat.recInf === 50 && Rl.mat.recSup === 50 && Rl.mat.amb.wmax === 0.3, 'losa: 50 y 50 mm, wmáx 0,3');
for (const [n, R] of [['muro', base], ['zapata', Rz], ['losa', Rl]]) ok(!R.comp.some(x => /Durabilidad/.test(x.c)), `${n}: sin líneas de clase de exposición`);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
