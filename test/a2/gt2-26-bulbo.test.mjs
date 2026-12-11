/* GT2-26 · el bulbo ve las capas finas: intersección exacta con los estratos, rozamiento
   ponderado y aviso de terreno flojo con una capa de cu 10. */
import { mod, ok, fin } from './_comun.mjs';
const { modeloPorDefecto } = await mod('src/js/core/proyecto.js');
const C = await mod('src/js/core/calculo.js');
const A = await mod('src/js/core/anclaje.js');
/* GT2-26 */
{
  const s = { n: 'Arena', dr: 'gran', g: 19, gs: 20, phi: 34, c: 0, cu: 0, N: 30, dd: 0.67, kh: 30000, E: 40, nu: 0.3 };
  const blanda = { ...s, n: 'Arcilla blanda', dr: 'coh', phi: 0, c: 0, cu: 10, N: 1 };
  /* bulbo de unos 4,1 a 8,4 m; capa blanda de 10 cm a 6,20–6,30 m, entre dos de las 12 muestras de antes */
  const estr = [{ ...s, e: 6.2 }, { ...blanda, e: 0.10 }, { ...s, n: 'Arena 2', e: 30 }];
  const sinCapa = [{ ...s, e: 6.2 }, { ...s, n: 'Arena 2', e: 30.1 }];
  const o = { z: 2, Rh: 80, zPie: 9, H: 6, beta: 25, sh: 2.5, dp: 0.15, situacion: 'provisional', gF: 1, libreMin: 5 };
  const a = A.calcularTirante({ ...o, estratos: estr }), b = A.calcularTirante({ ...o, estratos: sinCapa });
  const z1 = 2 + a.Lw * Math.sin(25 * Math.PI / 180), z2 = 2 + (a.Lw + a.Lb) * Math.sin(25 * Math.PI / 180);
  console.log(`   bulbo de ${z1.toFixed(2)} a ${z2.toFixed(2)} m · τ ${a.tau.toFixed(1)} con la capa, ${b.tau.toFixed(1)} sin ella`);
  ok(z1 < 6.2 && z2 > 6.3, 'GT2-26', 'caso de partida: el bulbo cruza la capa blanda');
  ok((a.avisos || []).some(x => /flojo/.test(x) && /Arcilla blanda/.test(x)), 'GT2-26', 'la capa de cu 10 se detecta como terreno flojo');
  ok(a.tau < b.tau, 'GT2-26', 'el rozamiento medio baja con la capa');
}
fin('GT2-26');
