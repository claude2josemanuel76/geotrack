/* GT2-13 · reacciones de los apoyos por su índice, con el elemento adoptado y las fases.
   GT2-44 · el Winkler de servicio del elemento discreto conserva su ancho eficaz. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
/* GT2-13: dos apoyos a 0,2 y 0,4 m */
{
  const m = modeloPorDefecto();
  m.geom.H = 5;
  m.geom.apoyos = [{ z: 0.2, tipo: 'codal', k: 20000 }, { z: 0.4, tipo: 'codal', k: 80000 }];
  const R = C.calcular(m);
  const ER = R.gob.tab.E.reacciones;
  console.log('   modelo:', ER.map(r => r.z.toFixed(2) + ' m ' + r.R.toFixed(1)).join(' · '), '| proyecto:', R.apoyosProyecto.map(a => a.Rw.toFixed(1)).join(' · '));
  ok(ER.length === 2 && Math.abs(ER[0].R - ER[1].R) > 1, 'GT2-13', 'caso de partida: los dos apoyos llevan reacciones distintas en el modelo');
  ok(R.apoyosProyecto.every((a, i) => a.Rw >= ER[i].R - 1e-9), 'GT2-13', 'cada apoyo con su reacción (no la del vecino)');
  ok(Math.abs(R.apoyosProyecto[0].Rw - R.apoyosProyecto[1].Rw) > 1, 'GT2-13', 'no se quedan con la misma');
  const fasesR = (R.fases || []).flatMap(f => (f.reacciones || []).map((r, i) => [i, r.R]));
  ok(fasesR.length > 0 && fasesR.every(([i, r]) => R.apoyosProyecto[i].Rw >= r - 1e-9), 'GT2-13', 'la de proyecto cubre todas las situaciones del elemento adoptado');
}
/* GT2-44: carril separado; servicio con el ancho eficaz */
{
  const m = modeloPorDefecto();
  m.geom.H = 2; m.acero.elemento = 'perfil'; m.acero.perfilH = 'HEB 200'; m.verif = { activa: true, L: 8, s: 1.5 };
  m.estratos = m.estratos.map(e => ({ ...e, phi: 34, c: 0, cu: 0 }));   // granular, φ 34°
  const R = C.calcular(m);
  const mj = R.mejorCarril;
  ok(mj && mj.f < 0.999 && mj.verif.equilibrio && mj.verif.Dnec <= mj.D + 0.005, 'GT2-44', `caso de partida: HEB 200 a 1,5 m con f = ${mj && mj.f.toFixed(2)} y en equilibrio`);
  if (mj) {
    const W = C.winkler(R.inp, R.estratos, R.gob.P, mj.D, 2.1 * mj.c.Ix / mj.s, 1, mj.f);
    console.log('   servicio del elemento:', R.despC.vMax.toFixed(2), 'mm; con su ancho eficaz', W.vMax.toFixed(2), 'mm');
    ok(Math.abs(R.despC.vMax - W.vMax) < 1e-6 && Math.abs(R.despC.L - (R.inp.H + R.D)) < 1e-9 && R.despC.conv, 'GT2-44', 'R.despC con mj.f y la hinca adoptada');
  }
}
fin('GT2-13 y GT2-44');
