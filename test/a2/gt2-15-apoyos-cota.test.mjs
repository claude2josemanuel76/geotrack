/* GT2-15 · Los apoyos del modelo de Winkler en su cota real (antes, en el nudo más próximo),
   con equilibrio y sin saltos al mover el apoyo menos que el paso de la malla. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const ID = 'GT2-15';
const caso = z => {
  const m = modeloPorDefecto(); m.geom.H = 5;
  m.geom.apoyos = [{ z, tipo: 'codal', k: 50000 }];
  const R = C.calcular(m, { rapido: true });
  return { R, E: R.gob.tab.E };
};
const rs = [];
for (const z of [1.00, 1.05, 1.10, 1.15, 1.20]) {
  const { E } = caso(z), r = E.reacciones[0];
  ok(Math.abs(r.z - z) < 0.005, ID, `apoyo a ${z.toFixed(2)} m calculado a ${r.z.toFixed(3)} m`);
  rs.push(r.R);
}
console.log('   reacciones (kN/m) con el codal a 1,00–1,20 m:', rs.map(x => x.toFixed(1)).join(' · '));
/* sin saltos: las diferencias sucesivas no cambian de signo ni se disparan */
const d = rs.slice(1).map((x, i) => x - rs[i]);
ok(d.every(x => Math.abs(x) < 0.15 * Math.max(...rs)), ID, 'la reacción varía con suavidad al mover el apoyo 5 cm');
/* equilibrio horizontal: lo que empuja el terreno lo recogen el apoyo y el empotramiento */
{
  const { E } = caso(1.1);
  const Rtot = E.reacciones.reduce((t, r) => t + r.R, 0);
  ok(Math.abs(E.Vfin) < 1e-3 * Math.max(1, Rtot), ID, `equilibrio: cortante en la punta ${E.Vfin.toExponential(2)} kN/m`);
}
fin(ID);
