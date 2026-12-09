/* Auditoría · GT-06 · Convergencia de Bishop.
   Cada círculo tiene que decir si su iteración ha convergido, en cuántas iteraciones
   y con qué residuo |F(FS) − FS|. Uno que no converge no puede ser el pésimo, y si
   no converge ninguno la global queda «no resuelta», nunca «cumple».
   Comprobación analítica: con el FS devuelto, la ecuación de Bishop se cumple
   (residuo ≤ 1e-4), evaluada aquí aparte con las rebanadas que devuelve el círculo. */
import { cargarFabrica } from './catalogos-prueba.mjs';
cargarFabrica();
import { modeloPorDefecto } from '../src/js/core/proyecto.js';
import { calcular, dictamen, estabilidadGlobal, bishopFS } from '../src/js/core/calculo.js';
import * as Muro from '../src/js/core/muro/modelo.js';
import { calcularMuro, contextoMuro } from '../src/js/core/muro/calculo.js';
import { estabilidadGlobalMuro } from '../src/js/core/muro/global.js';

let total = 0, fallos = 0;
const ok = (c, msg) => { total++; if (!c) { fallos++; console.log('  FALLO:', msg); } };

/* ecuación de Bishop simplificado con las rebanadas, independiente del bucle del programa */
const Fbishop = (sl, FS) => {
  let res = 0, mot = 0;
  for (const q of sl) {
    mot += q.W * q.sa;
    const ma = Math.max(q.ca + q.sa * q.tp / FS, 0.20);
    res += (q.c * q.b + (q.W - q.u * q.b) * q.tp) / ma;
  }
  return res / mot;
};

/* 1 · pantalla: el círculo pésimo declara su convergencia y cumple la ecuación */
const R = calcular(modeloPorDefecto());
const c = R.glob.crit;
ok(c.convergido === true && c.iteraciones > 0, 'el círculo pésimo declara convergido e iteraciones');
const r = bishopFS(R.inp, R.estratos, R.gob.P, c.xc, c.yc, c.R, 40, { rebanadas: true });
ok(r && r.rebanadas && Math.abs(Fbishop(r.rebanadas, r.FS) - r.FS) <= 1e-4 * Math.max(1, r.FS),
  'con el FS devuelto, la ecuación de Bishop se cumple: residuo ' + (r && r.rebanadas ? Math.abs(Fbishop(r.rebanadas, r.FS) - r.FS).toExponential(2) : '—'));

/* 2 · agotamiento forzado: con una sola iteración no hay convergencia y no se acepta */
const r1 = bishopFS(R.inp, R.estratos, R.gob.P, c.xc, c.yc, c.R, 40, { maxIt: 1 });
ok(r1 && r1.convergido === false, 'con una iteración el círculo se declara sin converger');
const g1 = estabilidadGlobal(R.inp, R.estratos, R.gob.P, R.D, { maxIt: 1 });
ok(!g1, 'si ningún círculo converge, no hay pésimo');
const l1 = dictamen({ ...R, glob: g1 }).R.find(x => /Estabilidad global/.test(x.c));
ok(l1 && !l1.ok, 'y la global no cumple: ' + (l1 && l1.v));

/* 3 · el FS no depende de la tolerancia más allá de 1e-4 */
const fino = bishopFS(R.inp, R.estratos, R.gob.P, c.xc, c.yc, c.R, 40, { tol: 1e-10, maxIt: 5000 });
ok(fino && Math.abs(fino.FS - r.FS) <= 2e-4 * Math.max(1, fino.FS), `FS ${r.FS} frente a ${fino && fino.FS} con tolerancia 1e-10`);

/* 4 · recuento: cuántos círculos de la búsqueda no convergen (se informa, no se esconde) */
ok(typeof R.glob.noConv === 'number', 'la búsqueda cuenta los círculos sin converger: ' + R.glob.noConv);

/* 5 · muro: lo mismo */
const RM = calcularMuro(Muro.modeloPorDefecto());
ok(RM.glob && RM.glob.convergido === true, 'muro: el círculo pésimo declara su convergencia');
const g1m = estabilidadGlobalMuro(RM.V.ctx, ['LP'], { maxIt: 1 });
ok(!g1m || g1m.fiable === false, 'muro: con una iteración el pésimo no existe o no es fiable');
{
  /* y el muro no puede cumplir con esa global: se fuerza en la comprobación final */
  const lm = (g => g === null ? null : g)(g1m);
  console.log('muro con una iteración →', lm ? `FS ${lm.FS.toFixed(2)} · fiable ${lm.fiable} · sin converger ${lm.noConv}` : 'sin pésimo');
}
/* control de la pantalla: con iteraciones normales el pésimo es fiable */
ok(R.glob.fiable === true && RM.glob.fiable === true, 'con iteraciones normales, pantalla y muro son fiables');

console.log('pantalla: FS', c.FS.toFixed(4), '· iteraciones', c.iteraciones, '· sin converger', R.glob.noConv, 'de', R.glob.n);
console.log('muro: FS', RM.glob && RM.glob.FS.toFixed(4), '· iteraciones', RM.glob && RM.glob.iteraciones);
console.log(`\n${total - fallos}/${total} comprobaciones correctas`);
if (fallos) process.exit(1);
