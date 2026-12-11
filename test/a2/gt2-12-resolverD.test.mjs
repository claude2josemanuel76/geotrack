/* GT2-12 · La búsqueda de la hinca del equilibrio recorre hasta Dmax: con la raíz en el
   último tramo no devuelve 0,05 m, y la hinca devuelta cumple (residuo ≥ 0). */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const ID = 'GT2-12';
const R = C.calcular(modeloPorDefecto());
const P = R.gob.P, inp = R.inp;
const D0 = C.resolverD(P, inp, 1);
ok(D0 > 0.5, ID, `caso de partida: D = ${D0.toFixed(3)} m con Dmax ${inp.Dmax}`);
for (const d of [0.0005, 0.001, 0.003, 0.01, 0.02]) {
  const i2 = { ...inp, Dmax: D0 + d };
  const D = C.resolverD(P, i2, 1);
  const mo = D != null ? C.momentos(P, i2, D, 1) : null;
  ok(D != null && Math.abs(D - D0) < 2e-3 && mo.Mr - i2.FS * mo.Md >= -1e-6 * Math.max(1, mo.Md) && D <= i2.Dmax + 1e-9, ID,
     `Dmax = D + ${d} m: devuelve ${D == null ? 'null' : D.toFixed(4)} (esperado ${D0.toFixed(4)})`);
}
fin(ID);
