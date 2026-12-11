/* GT2-06 · el cortante sale de la ley del modelo, no de la pendiente media del momento.
   GT2-09 · una ley de cortante inválida no da éxito.
   Los dos se corrigieron en 3.13.9 (antes de la referencia 3.13.11): prueba de protección. */
import { mod, ok, fin } from './_comun.mjs';
const K = await mod('src/js/core/cortante.js');
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
/* GT2-06: M = 500·z² en 0–0,2 m → V = 1000·z, Vmáx 200 kN; la pendiente media entre los extremos da 100 */
{
  const E = { zs: [0, 0.2], Ms: [0, 20], Vs: [0, 200] };
  const r = K.comprobarLey(E, 170, 1e6, 1, 1);
  ok(Math.abs(r.VEd - 200) < 1e-9 && !r.cumple && r.exacto, 'GT2-06', `VEd = ${r.VEd} kN frente a VRd 170: no cumple`);
  /* y los modelos reales dan su ley de cortante */
  for (const [nom, ap] of [['voladizo', []], ['con codal', [{ z: 1, tipo: 'codal', k: 50000 }]]]) {
    const m = modeloPorDefecto(); m.geom.H = 4; m.geom.apoyos = ap;
    const R = C.calcular(m, { rapido: true }), E2 = R.gob.tab.E;
    ok(Array.isArray(E2.Vs) && E2.Vs.length === E2.Ms.length, 'GT2-06', `${nom}: la ley de esfuerzos trae su cortante (Vs)`);
    const mj = R.mejorCarril;
    if (mj && mj.E) ok(Array.isArray(mj.E.Vs) && mj.E.Vs.length === mj.E.Ms.length, 'GT2-06', `${nom}: también la del elemento discreto`);
  }
  /* mayoración: la escala (separación) multiplica el cortante */
  const r2 = K.comprobarLey(E, 300, 1e6, 1.5, 1);
  ok(Math.abs(r2.VEd - 300) < 1e-9, 'GT2-06', 'a 1,5 m de separación, 300 kN por elemento');
}
/* GT2-09 */
{
  const base = { zs: [0, 1, 2], Ms: [0, 10, 0], Vs: [0, 10, -10] };
  const malos = {
    'vacía': [{ zs: [], Ms: [], Vs: [] }, 100, 100, 1],
    'con NaN': [{ ...base, Ms: [0, NaN, 0] }, 100, 100, 1],
    'NaN en Vs': [{ ...base, Vs: [0, NaN, 1] }, 100, 100, 1],
    'longitudes dispares': [{ ...base, zs: [0, 1] }, 100, 100, 1],
    'malla no creciente': [{ ...base, zs: [0, 2, 1] }, 100, 100, 1],
    'escala 0': [base, 100, 100, 0],
    'escala negativa': [base, 100, 100, -1],
    'VRd infinita': [base, Infinity, 100, 1],
    'VRd 0': [base, 0, 100, 1],
    'sin ley': [null, 100, 100, 1],
  };
  for (const [n, [E, V, M, s]] of Object.entries(malos)) {
    const r = K.comprobarLey(E, V, M, s, 1);
    ok(!r.cumple && r.noResuelto, 'GT2-09', `ley ${n}: no cumple, sin resolver`);
  }
  /* contrato de signos: un cortante negativo cuenta por su valor absoluto */
  const r = K.comprobarLey({ zs: [0, 1], Ms: [0, -50], Vs: [0, -150] }, 100, 1e6, 1, 1);
  ok(Math.abs(r.VEd - 150) < 1e-9 && !r.cumple, 'GT2-09', 'cortante negativo de 150 frente a 100: no cumple');
}
fin('GT2-06 y GT2-09');
