/* GT2-25 · al alargar los tirantes por Kranz se conservan la situación (permanente: F 1,50 y
   FR 1,65), γF y la longitud libre mínima. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const A = await mod('src/js/core/anclaje.js');
/* GT2-25 */
{
  const m = modeloPorDefecto(); m.geom.H = 6; m.estratos = m.estratos.map(e => ({ ...e, phi: 30 }));
  m.geom.apoyos = [{ z: 1, tipo: 'anclaje', k: 20000 }];
  m.anclaje = { ...m.anclaje, situacion: 'permanente', libreMin: 5 };
  const R = C.calcular(m, { rapido: true });
  const t0 = R.tirantes.lista[0];
  ok(t0.F === 1.5 && t0.FR === 1.65, 'GT2-25', `caso de partida: permanente, F ${t0.F} y FR ${t0.FR}`);
  const Lw0 = t0.Lw;
  A.kranzAlargando(R, m.anclaje, 3.0, 0.25);          // FS 3 exigido: obliga a alargar
  const t = R.tirantes.lista[0];
  console.log(`   tras alargar: Lw ${Lw0.toFixed(1)} → ${t.Lw.toFixed(1)} m · F ${t.F} · FR ${t.FR} · ${t.situacion} · γF ${t.gF}`);
  ok(t.Lw > Lw0, 'GT2-25', 'Kranz ha alargado el tirante');
  ok(t.F === 1.5 && t.FR === 1.65 && t.situacion === 'permanente', 'GT2-25', 'sigue siendo permanente: F 1,50 y FR 1,65');
  ok(t.gF === t0.gF, 'GT2-25', `con el mismo γF (${t0.gF})`);
}
fin('GT2-25');
