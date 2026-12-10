/* Auditoría · GT-16 · Durabilidad: matriz de clases XC/XS/XD/XF/XA/XM con su edición;
   recubrimiento, resistencia y fisura por clase; las no soportadas bloquean. */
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
ok(Array.isArray(D.CLASES_EXPOSICION) && typeof D.EDICION_DURABILIDAD === 'string', 'falta la matriz de clases con su edición');
const cl = D.CLASES_EXPOSICION || [];
for (const fam of ['XC', 'XS', 'XD', 'XF', 'XA', 'XM']) ok(cl.some(c => c.id.startsWith(fam)) || Object.keys(D.CLASES_NO_SOPORTADAS || {}).some(k => k.startsWith(fam)), `familia ${fam} en la matriz`);
const esp = { XC1: 25, XC2: 35, XC3: 35, XC4: 40, XD1: 45, XD2: 50, XD3: 55, XS1: 45, XS2: 50, XS3: 55 };
for (const [k, r] of Object.entries(esp)) ok(cl.find(c => c.id === k)?.rec === r, `${k}: recubrimiento nominal ${r} mm (EN 1992-1-1 tabla 4.4N, S4 + 10)`);
ok(cl.find(c => c.id === 'XM2')?.rec === 50 && cl.find(c => c.id === 'XM3')?.rec === 55, 'XM: capa de sacrificio sobre XC4');
const lineas = (R, re = /Durabilidad/) => (R.comp || []).filter(x => re.test(x.c));
const muro = (amb, mat = {}) => { const m = Mu.modeloPorDefecto(); m.geom.modo = 'manual'; Object.assign(m.material, { ambiente: amb }, mat); return m; };
/* muro XC2 por defecto: cumple */
const R2 = calcularMuro(muro('XC2'));
ok(lineas(R2).length === 3 && lineas(R2).every(x => x.ok), 'muro XC2: resistencia y dos recubrimientos cumplen');
/* XS3 con el recubrimiento de XC2: no cumple el alzado */
const RS = calcularMuro(muro('XS3'));
ok(lineas(RS, /recubrimiento del alzado/)[0]?.ok === false && lineas(RS, /recubrimiento del alzado/)[0]?.e === '≥ 55 mm', 'muro XS3 con 35 mm: el recubrimiento no cumple (≥ 55)');
/* XD3 con HA-30: resistencia mínima 35 */
const RD = calcularMuro(muro('XD3', { rec: 55, recZ: 55 }));
ok(lineas(RD, /resistencia mínima/)[0]?.ok === false, 'muro XD3 con HA-30: resistencia insuficiente (≥ 35)');
ok(/a\/c ≤ 0,45/.test(lineas(RD, /resistencia mínima/)[0]?.n || ''), 'la dosificación se escribe como requisito');
/* zapata XC3 con HA-25 */
const z = Za.modeloPorDefecto(); z.material.ambiente = 'XC3';
const RZ = calcularZapata(z);
ok(lineas(RZ, /resistencia mínima/)[0]?.ok === false, 'zapata XC3 con HA-25: no llega a 30 MPa');
/* losa XA2: requisito de cemento */
const l = Lo.modeloPorDefecto(); l.material.ambiente = 'XA2';
const RL = calcularLosa(l);
ok(/sulfatos/.test(lineas(RL, /resistencia mínima/)[0]?.n || '') && lineas(RL).length === 3, 'losa XA2: cemento resistente a sulfatos como requisito, dos recubrimientos');
/* no soportadas: bloquean en validar y en el cálculo; no se sustituyen por XC2 */
for (const id of ['XF3', 'XA3', 'XZ9']) {
  const m = muro(id);
  ok(Mu.validar(m).some(e => e.includes(id)), `${id}: validar lo bloquea`);
  const R = calcularMuro(m);
  ok(lineas(R).some(x => !x.ok && x.noResuelto), `${id}: el cálculo no lo da por bueno`);
}
/* la fisura usa la de la clase */
const Rw = calcularMuro(muro('XS2', { rec: 50, recZ: 50 }));
ok(Rw.V.ctx.mat.amb.wmax === 0.2, 'XS2: wmáx 0,2 mm en la fisuración');
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
