/* GT2-42 · Losa de 50 × 50 m con malla de 0,10 m: la memoria se estima antes de montar las
   matrices y el cálculo se rechaza con un mensaje y una malla que sí cabe (sin provocar un
   desbordamiento de memoria de verdad: en la versión de referencia no se llega a calcular). */
import { mod, ok, fin } from './_comun.mjs';
const P = await mod('src/js/core/losa/placa.js');
const ID = 'GT2-42';
if (typeof P.memoriaPlaca !== 'function') {
  ok(false, ID, 'no hay estimación de memoria previa (no se calcula: provocaría un desbordamiento real)');
} else {
  const { modeloPorDefecto } = await mod('src/js/core/losa/modelo.js');
  const { calcularLosa } = await mod('src/js/core/losa/calculo.js');
  const { generarMalla } = await mod('src/js/core/losa/malla.js');
  const { plantaDe } = await mod('src/js/core/losa/planta.js');
  const m = modeloPorDefecto();
  Object.assign(m.geom, { forma: 'rect', Lx: 50, Ly: 50, h: 0.5, malla: 0.1, canto: 'verificar', zonas: [], huecos: [] });
  m.cargas = { pilares: [], lineas: [], zonas: [], uniforme: { G: 10, Q: 5 } };
  const t0 = Date.now();
  let err = null;
  try { calcularLosa(m); } catch (e) { err = e; }
  console.log(`   ${Date.now() - t0} ms · ${err ? err.message : 'sin rechazo'}`);
  ok(err && err.codigo === 'MEMORIA', ID, 'rechazo controlado, con su código');
  ok(err && Date.now() - t0 < 5000, ID, 'sin llegar a montar las matrices (menos de 5 s)');
  ok(err && /usa una malla de/.test(err.message) && err.mallaPropuesta > 0.1, ID, `propone una malla (${err && err.mallaPropuesta} m)`);
  if (err && err.mallaPropuesta) {
    const mem = P.memoriaPlaca(generarMalla(plantaDe({ ...m.geom, malla: err.mallaPropuesta }), m.cargas, {}));
    ok(mem.n > 1000 && mem.bytes <= P.LIMITE_MEMORIA_LOSA, ID, `con ${err.mallaPropuesta} m cabe (${(mem.bytes / 1e9).toFixed(2)} GB)`);
  }
}
fin(ID);
