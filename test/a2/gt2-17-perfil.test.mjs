/* GT2-17 · un mismo círculo da el mismo FS aunque el perfil de tensiones sea más corto
   (antes, por debajo del perfil, la tensión se quedaba constante). */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
/* GT2-17 */
{
  const m = modeloPorDefecto(); m.geom.H = 4; m.estratos = m.estratos.map(e => ({ ...e, phi: 30, c: 5 }));
  const R = C.calcular(m);
  const corto = C.perfilEmpujes({ ...R.inp, Dmax: 4 }, R.estratos, 'LP'), largo = C.perfilEmpujes({ ...R.inp, Dmax: 30 }, R.estratos, 'LP');
  /* círculo que baja hasta unos 16 m: por debajo del perfil corto (8 m) */
  const a = C.bishopFS(R.inp, R.estratos, corto, 2, 4, 20, 40), b = C.bishopFS(R.inp, R.estratos, largo, 2, 4, 20, 40);
  console.log('   FS perfil corto', a && a.FS.toFixed(3), '· largo', b && b.FS.toFixed(3));
  ok(a && b && Math.abs(a.FS - b.FS) < 0.005 * b.FS, 'GT2-17', 'mismo círculo, mismo FS con perfil corto y largo');
}
fin('GT2-17');
